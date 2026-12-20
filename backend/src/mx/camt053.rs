//! MT940 / MT950 <-> camt.053.001.08 (BankToCustomerStatementV08) conversion.

use mx_message::document::camt_053_001_08::{
    AccountIdentification4Choice1, AccountStatement91, ActiveOrHistoricCurrencyAndAmount,
    BalanceType10Choice1, BalanceType131, BankToCustomerStatementV08,
    BankTransactionCodeStructure41, BranchAndFinancialInstitutionIdentification61, CashAccount391,
    CashBalance81, CreditDebitCode, DateAndDateTime2Choice1, EntryDetails91, EntryStatus1Choice1,
    EntryTransaction101, ExternalEntryStatus1Codefixed, FinancialInstitutionIdentification181,
    GenericAccountIdentification11, GroupHeader811, Pagination1,
    ProprietaryBankTransactionCodeStructure11, RemittanceInformation161, ReportEntry101,
    TransactionReferences61,
};
use quick_xml::de::from_str as xml_from_str;
use swift_mt_message::fields::{
    Field20, Field25NoOption, Field28C, Field60, Field60F, Field61, Field62, Field62F, Field64,
    Field65, Field86,
};
use swift_mt_message::{MT940, MT940StatementLine, MT950, SwiftMessage, headers::*};

use crate::dto::{ApiError, MxFieldMapping};
use crate::mx::{
    BIZ_SVC_CORE, MappingBuilder, MxContext, MxDocumentInput, MxParseOutcome, build_envelope,
    date_to_mx, format_mt_amount, format_mx_amount, header_parties, mx_datetime,
    mx_validation_warnings, pad_bic_12, parse_mx_date, serialize_app_hdr, serialize_document,
    wrap_mt_lines,
};

// ---------------------------------------------------------------------------
// MT940 -> camt.053.001.08
// ---------------------------------------------------------------------------

pub fn mt940_to_camt053(msg: &SwiftMessage<MT940>) -> (String, Vec<MxFieldMapping>, Vec<String>) {
    let f = &msg.fields;
    let (sender, receiver) = header_parties(msg);
    let stmt_date = date_to_mx(f.field_60f.value_date);
    let ctx = MxContext {
        sender: sender.clone(),
        receiver: receiver.clone(),
        msg_id: f.field_20.reference.clone(),
        cre_dt: mx_datetime(&stmt_date),
        msg_def: "camt.053.001.08".to_string(),
        biz_svc: BIZ_SVC_CORE.to_string(),
    };
    let mut mb = MappingBuilder::default();
    let currency = f.field_60f.currency.clone();

    mb.add(
        "map-block1",
        "Block1",
        "Basic Header (Sender BIC)",
        &sender,
        "Stmt/Acct/Svcr/FinInstnId/BICFI",
        "Svcr",
        &sender,
        "mapped",
    );
    mb.add(
        "map-block2",
        "Block2",
        "Application Header (Receiver BIC)",
        &receiver,
        "AppHdr/To",
        "To",
        &receiver,
        "mapped",
    );
    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &f.field_20.reference,
        "GrpHdr/MsgId + AppHdr/BizMsgIdr + Stmt/Id",
        "MsgId",
        &f.field_20.reference,
        "mapped",
    );
    if let Some(ref f21) = f.field_21 {
        mb.add_lossy_unmapped("map-21", "21", "Related Reference", &f21.reference);
    }
    mb.add(
        "map-25",
        "25",
        "Account Identification",
        &f.field_25.authorisation,
        "Stmt/Acct/Id (IBAN or Othr/Id)",
        "Id",
        &f.field_25.authorisation,
        "mapped",
    );

    let seq = f
        .field_28c
        .sequence_number
        .unwrap_or(f.field_28c.statement_number);
    let seq_display = match f.field_28c.sequence_number {
        Some(seq) => format!("{}/{}", f.field_28c.statement_number, seq),
        None => format!("{}", f.field_28c.statement_number),
    };
    mb.add(
        "map-28c",
        "28C",
        "Statement/Sequence Number",
        &seq_display,
        "Stmt/LglSeqNb + Stmt/ElctrncSeqNb",
        "LglSeqNb",
        &seq_display,
        "mapped",
    );

    // Opening balance 60F -> Bal OPBD
    let opening = balance_from_balance_fields(
        "OPBD",
        &f.field_60f.debit_credit_mark,
        f.field_60f.value_date,
        &currency,
        f.field_60f.amount,
    );
    mb.add(
        "map-60f",
        "60F",
        "Opening Balance",
        &balance_display(
            &f.field_60f.debit_credit_mark,
            f.field_60f.value_date,
            &currency,
            f.field_60f.amount,
        ),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=OPBD] (Amt[@Ccy], CdtDbtInd, Dt/Dt)",
        "Amt",
        &format!(
            "{} {}",
            currency,
            format_mx_amount(f.field_60f.amount, &currency)
        ),
        "mapped",
    );

    // Statement lines 61 (+86) -> Ntry
    let mut entries: Vec<ReportEntry101> = Vec::new();
    for (i, line) in f.statement_lines.iter().enumerate() {
        entries.push(entry_from_statement_line(line, &currency, &mut mb, i));
    }

    // Closing balance 62F -> Bal CLBD
    let closing = balance_from_balance_fields(
        "CLBD",
        &f.field_62f.debit_credit_mark,
        f.field_62f.value_date,
        &f.field_62f.currency,
        f.field_62f.amount,
    );
    mb.add(
        "map-62f",
        "62F",
        "Closing Balance",
        &balance_display(
            &f.field_62f.debit_credit_mark,
            f.field_62f.value_date,
            &f.field_62f.currency,
            f.field_62f.amount,
        ),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=CLBD] (Amt[@Ccy], CdtDbtInd, Dt/Dt)",
        "Amt",
        &format!(
            "{} {}",
            f.field_62f.currency,
            format_mx_amount(f.field_62f.amount, &f.field_62f.currency)
        ),
        "mapped",
    );

    let mut bals = vec![opening, closing];
    if let Some(ref f64) = f.field_64 {
        bals.push(balance_from_balance_fields(
            "CLAV",
            &f64.debit_credit_mark,
            f64.value_date,
            &f64.currency,
            f64.amount,
        ));
        mb.add(
            "map-64",
            "64",
            "Closing Available Balance",
            &balance_display(
                &f64.debit_credit_mark,
                f64.value_date,
                &f64.currency,
                f64.amount,
            ),
            "Stmt/Bal[Tp/CdOrPrtry/Cd=CLAV]",
            "Amt",
            &format!(
                "{} {}",
                f64.currency,
                format_mx_amount(f64.amount, &f64.currency)
            ),
            "mapped",
        );
    }
    if let Some(ref f65s) = f.field_65 {
        for (i, f65) in f65s.iter().enumerate() {
            bals.push(balance_from_balance_fields(
                "FWAV",
                &f65.debit_credit_mark,
                f65.value_date,
                &f65.currency,
                f65.amount,
            ));
            mb.add(
                &format!("map-65-{i}"),
                "65",
                "Forward Available Balance",
                &balance_display(
                    &f65.debit_credit_mark,
                    f65.value_date,
                    &f65.currency,
                    f65.amount,
                ),
                "Stmt/Bal[Tp/CdOrPrtry/Cd=FWAV]",
                "Amt",
                &format!(
                    "{} {}",
                    f65.currency,
                    format_mx_amount(f65.amount, &f65.currency)
                ),
                "mapped",
            );
        }
    }

    let doc = BankToCustomerStatementV08 {
        grp_hdr: GroupHeader811 {
            msg_id: ctx.msg_id.clone(),
            cre_dt_tm: ctx.cre_dt.clone(),
            msg_rcpt: None,
            orgnl_biz_qry: None,
            addtl_inf: None,
        },
        stmt: AccountStatement91 {
            id: f.field_20.reference.clone(),
            stmt_pgntn: Pagination1 {
                pg_nb: "1".to_string(),
                last_pg_ind: true,
            },
            elctrnc_seq_nb: Some(seq as f64),
            rptg_seq: None,
            lgl_seq_nb: Some(f.field_28c.statement_number as f64),
            cre_dt_tm: Some(ctx.cre_dt.clone()),
            fr_to_dt: None,
            cpy_dplct_ind: None,
            rptg_src: None,
            acct: CashAccount391 {
                id: acct_id(&f.field_25.authorisation),
                tp: None,
                ccy: currency.clone(),
                nm: None,
                prxy: None,
                ownr: None,
                svcr: Some(bif61_from_bic(&sender)),
            },
            rltd_acct: None,
            intrst: None,
            bal: bals,
            txs_summry: None,
            ntry: Some(entries.into_iter().map(Box::new).collect()),
            addtl_stmt_inf: None,
        },
    };

    let app_hdr = ctx.build_app_hdr();
    let mut warnings = mb.warnings.clone();
    warnings.extend(mx_validation_warnings(&doc, "Document"));
    warnings.extend(mx_validation_warnings(&app_hdr, "AppHdr"));

    let doc_xml = serialize_document(&doc, "BankToCustomerStatementV08", "BkToCstmrStmt")
        .expect("document serialization cannot fail after rename");
    let hdr_xml = serialize_app_hdr(&app_hdr).expect("AppHdr serialization cannot fail");
    let xml = build_envelope(&hdr_xml, &doc_xml, &ctx.document_namespace())
        .expect("envelope XML is well-formed");

    (xml, mb.mappings, warnings)
}

// ---------------------------------------------------------------------------
// MT950 -> camt.053.001.08
// ---------------------------------------------------------------------------

pub fn mt950_to_camt053(msg: &SwiftMessage<MT950>) -> (String, Vec<MxFieldMapping>, Vec<String>) {
    let f = &msg.fields;
    let (sender, receiver) = header_parties(msg);
    let stmt_date = date_to_mx(match &f.field_60 {
        Field60::F(b) => b.value_date,
        Field60::M(b) => b.value_date,
    });
    let ctx = MxContext {
        sender: sender.clone(),
        receiver: receiver.clone(),
        msg_id: f.field_20.reference.clone(),
        cre_dt: mx_datetime(&stmt_date),
        msg_def: "camt.053.001.08".to_string(),
        biz_svc: BIZ_SVC_CORE.to_string(),
    };
    let mut mb = MappingBuilder::default();

    mb.add(
        "map-block1",
        "Block1",
        "Basic Header (Sender BIC)",
        &sender,
        "Stmt/Acct/Svcr/FinInstnId/BICFI",
        "Svcr",
        &sender,
        "mapped",
    );
    mb.add(
        "map-block2",
        "Block2",
        "Application Header (Receiver BIC)",
        &receiver,
        "AppHdr/To",
        "To",
        &receiver,
        "mapped",
    );
    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &f.field_20.reference,
        "GrpHdr/MsgId + AppHdr/BizMsgIdr + Stmt/Id",
        "MsgId",
        &f.field_20.reference,
        "mapped",
    );
    mb.add(
        "map-25",
        "25",
        "Account Identification",
        &f.field_25.authorisation,
        "Stmt/Acct/Id (IBAN or Othr/Id)",
        "Id",
        &f.field_25.authorisation,
        "mapped",
    );

    let seq = f
        .field_28c
        .sequence_number
        .unwrap_or(f.field_28c.statement_number);
    let seq_display = match f.field_28c.sequence_number {
        Some(seq) => format!("{}/{}", f.field_28c.statement_number, seq),
        None => format!("{}", f.field_28c.statement_number),
    };
    mb.add(
        "map-28c",
        "28C",
        "Statement/Sequence Number",
        &seq_display,
        "Stmt/LglSeqNb + Stmt/ElctrncSeqNb",
        "LglSeqNb",
        &seq_display,
        "mapped",
    );

    // Opening balance
    let (open_mark, open_date, open_ccy, open_amt) = match &f.field_60 {
        Field60::F(b) => (
            b.debit_credit_mark.clone(),
            b.value_date,
            b.currency.clone(),
            b.amount,
        ),
        Field60::M(b) => {
            mb.warn("MT950 field 60M (interim opening balance) mapped to camt.053 OPBD balance");
            (
                b.debit_credit_mark.clone(),
                b.value_date,
                b.currency.clone(),
                b.amount,
            )
        }
    };
    let opening = balance_from_balance_fields("OPBD", &open_mark, open_date, &open_ccy, open_amt);
    mb.add(
        "map-60",
        "60",
        "Opening Balance",
        &balance_display(&open_mark, open_date, &open_ccy, open_amt),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=OPBD]",
        "Amt",
        &format!("{} {}", open_ccy, format_mx_amount(open_amt, &open_ccy)),
        "mapped",
    );

    let currency = open_ccy.clone();
    let mut entries: Vec<ReportEntry101> = Vec::new();
    if let Some(ref lines) = f.field_61 {
        for (i, field_61) in lines.iter().enumerate() {
            entries.push(entry_from_field61(field_61, &currency, &mut mb, i));
        }
    }

    // Closing balance
    let (close_mark, close_date, close_ccy, close_amt) = match &f.field_62 {
        Field62::F(b) => (
            b.debit_credit_mark.clone(),
            b.value_date,
            b.currency.clone(),
            b.amount,
        ),
        Field62::M(b) => {
            mb.warn("MT950 field 62M (interim closing balance) mapped to camt.053 CLBD balance");
            (
                b.debit_credit_mark.clone(),
                b.value_date,
                b.currency.clone(),
                b.amount,
            )
        }
    };
    let closing =
        balance_from_balance_fields("CLBD", &close_mark, close_date, &close_ccy, close_amt);
    mb.add(
        "map-62",
        "62",
        "Closing Balance",
        &balance_display(&close_mark, close_date, &close_ccy, close_amt),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=CLBD]",
        "Amt",
        &format!("{} {}", close_ccy, format_mx_amount(close_amt, &close_ccy)),
        "mapped",
    );

    let mut bals = vec![opening, closing];
    if let Some(ref f64) = f.field_64 {
        bals.push(balance_from_balance_fields(
            "CLAV",
            &f64.debit_credit_mark,
            f64.value_date,
            &f64.currency,
            f64.amount,
        ));
        mb.add(
            "map-64",
            "64",
            "Closing Available Balance",
            &balance_display(
                &f64.debit_credit_mark,
                f64.value_date,
                &f64.currency,
                f64.amount,
            ),
            "Stmt/Bal[Tp/CdOrPrtry/Cd=CLAV]",
            "Amt",
            &format!(
                "{} {}",
                f64.currency,
                format_mx_amount(f64.amount, &f64.currency)
            ),
            "mapped",
        );
    }

    let doc = BankToCustomerStatementV08 {
        grp_hdr: GroupHeader811 {
            msg_id: ctx.msg_id.clone(),
            cre_dt_tm: ctx.cre_dt.clone(),
            msg_rcpt: None,
            orgnl_biz_qry: None,
            addtl_inf: None,
        },
        stmt: AccountStatement91 {
            id: f.field_20.reference.clone(),
            stmt_pgntn: Pagination1 {
                pg_nb: "1".to_string(),
                last_pg_ind: true,
            },
            elctrnc_seq_nb: Some(seq as f64),
            rptg_seq: None,
            lgl_seq_nb: Some(f.field_28c.statement_number as f64),
            cre_dt_tm: Some(ctx.cre_dt.clone()),
            fr_to_dt: None,
            cpy_dplct_ind: None,
            rptg_src: None,
            acct: CashAccount391 {
                id: acct_id(&f.field_25.authorisation),
                tp: None,
                ccy: currency,
                nm: None,
                prxy: None,
                ownr: None,
                svcr: Some(bif61_from_bic(&sender)),
            },
            rltd_acct: None,
            intrst: None,
            bal: bals,
            txs_summry: None,
            ntry: (!entries.is_empty()).then(|| entries.into_iter().map(Box::new).collect()),
            addtl_stmt_inf: None,
        },
    };

    let app_hdr = ctx.build_app_hdr();
    let mut warnings = mb.warnings.clone();
    warnings.extend(mx_validation_warnings(&doc, "Document"));
    warnings.extend(mx_validation_warnings(&app_hdr, "AppHdr"));

    let doc_xml = serialize_document(&doc, "BankToCustomerStatementV08", "BkToCstmrStmt")
        .expect("document serialization cannot fail after rename");
    let hdr_xml = serialize_app_hdr(&app_hdr).expect("AppHdr serialization cannot fail");
    let xml = build_envelope(&hdr_xml, &doc_xml, &ctx.document_namespace())
        .expect("envelope XML is well-formed");

    (xml, mb.mappings, warnings)
}

// ---------------------------------------------------------------------------
// camt.053.001.08 -> MT940 / MT950
// ---------------------------------------------------------------------------

pub fn camt053_to_mt(input: &MxDocumentInput, target: &str) -> Result<MxParseOutcome, ApiError> {
    let doc: BankToCustomerStatementV08 = xml_from_str(&input.inner_xml)
        .map_err(|e| ApiError::parse_error(format!("Invalid camt.053 Document: {e}")))?;
    let mut mb = MappingBuilder::default();
    let stmt = &doc.stmt;

    let sender = input
        .app_hdr
        .as_ref()
        .and_then(|h| h.sender.clone())
        .or_else(|| {
            stmt.acct
                .svcr
                .as_ref()
                .and_then(|s| s.fin_instn_id.bicfi.clone())
                .filter(|b| !b.is_empty())
        })
        .unwrap_or_else(|| {
            mb.warn("No AppHdr/Fr or Acct/Svcr BIC present; sender defaulted to DEUTDEFF");
            "DEUTDEFF".to_string()
        });
    let receiver = input
        .app_hdr
        .as_ref()
        .and_then(|h| h.receiver.clone())
        .unwrap_or_else(|| {
            mb.warn("No AppHdr/To BIC present; receiver defaulted to CHASUS33");
            "CHASUS33".to_string()
        });

    // :20:
    let reference = if !doc.grp_hdr.msg_id.is_empty() {
        doc.grp_hdr.msg_id.clone()
    } else {
        stmt.id.clone()
    };
    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &reference,
        "GrpHdr/MsgId + Stmt/Id",
        "MsgId",
        &doc.grp_hdr.msg_id,
        "mapped",
    );

    // :25:
    let account = acct_id_string(&stmt.acct.id).ok_or_else(|| {
        ApiError::parse_error("Stmt/Acct/Id is missing (no IBAN or Othr/Id present)")
    })?;
    mb.add(
        "map-25",
        "25",
        "Account Identification",
        &account,
        "Stmt/Acct/Id (IBAN or Othr/Id)",
        "Id",
        &account,
        "mapped",
    );

    // :28C:
    let statement_number = stmt.lgl_seq_nb.map(|v| v as u32);
    let seq_number = stmt.elctrnc_seq_nb.map(|v| v as u32);
    let field_28c = match (statement_number, seq_number) {
        (Some(stmt_nb), Some(seq_nb)) => Field28C {
            statement_number: stmt_nb,
            sequence_number: Some(seq_nb),
        },
        (None, Some(seq_nb)) => {
            mb.warn("Stmt/LglSeqNb missing; field 28C statement number derived from ElctrncSeqNb");
            Field28C {
                statement_number: seq_nb,
                sequence_number: None,
            }
        }
        (Some(stmt_nb), None) => Field28C {
            statement_number: stmt_nb,
            sequence_number: None,
        },
        (None, None) => {
            mb.warn("No statement sequence numbers present; field 28C defaulted to 1");
            Field28C {
                statement_number: 1,
                sequence_number: None,
            }
        }
    };
    let seq28_display = match field_28c.sequence_number {
        Some(seq) => format!("{}/{}", field_28c.statement_number, seq),
        None => format!("{}", field_28c.statement_number),
    };
    mb.add(
        "map-28c",
        "28C",
        "Statement/Sequence Number",
        &seq28_display,
        "Stmt/LglSeqNb + Stmt/ElctrncSeqNb",
        "LglSeqNb",
        &stmt.lgl_seq_nb.map(|v| v.to_string()).unwrap_or_default(),
        "mapped",
    );

    // Balances
    let mut opening: Option<&CashBalance81> = None;
    let mut closing: Option<&CashBalance81> = None;
    let mut clav: Option<&CashBalance81> = None;
    let mut fwav: Vec<&CashBalance81> = Vec::new();
    for (idx, bal) in stmt.bal.iter().enumerate() {
        let cd = bal
            .tp
            .cd_or_prtry
            .cd
            .clone()
            .or_else(|| bal.tp.cd_or_prtry.prtry.clone())
            .unwrap_or_default();
        match cd.as_str() {
            "OPBD" => {
                if opening.is_none() {
                    opening = Some(bal);
                }
            }
            "CLBD" => closing = Some(bal),
            "CLAV" => clav = Some(bal),
            "FWAV" => fwav.push(bal),
            "ITBD" => {
                let has_later_final = stmt.bal[idx + 1..].iter().any(|b| {
                    let c = b.tp.cd_or_prtry.cd.clone().unwrap_or_default();
                    c == "OPBD" || c == "CLBD"
                });
                if has_later_final {
                    if opening.is_none() {
                        opening = Some(bal);
                    }
                } else if closing.is_none() {
                    closing = Some(bal);
                }
            }
            other => {
                mb.warn(format!("Unknown balance type code '{other}' ignored"));
            }
        }
    }

    let opening = opening.ok_or_else(|| {
        ApiError::parse_error(
            "Stmt/Bal with type OPBD (or ITBD opening) is required for MT conversion",
        )
    })?;
    let closing = closing.ok_or_else(|| {
        ApiError::parse_error(
            "Stmt/Bal with type CLBD (or ITBD closing) is required for MT conversion",
        )
    })?;

    let bal_to_fields =
        |bal: &CashBalance81| -> Result<(String, chrono::NaiveDate, String, f64), ApiError> {
            let mark = cdt_dbt_mark(&bal.cdt_dbt_ind).to_string();
            let date = bal
                .dt
                .dt
                .as_ref()
                .or(bal.dt.dt_tm.as_ref())
                .map(|d| parse_mx_date(d))
                .transpose()
                .map_err(|e| ApiError::parse_error(format!("Invalid balance date: {e}")))?
                .ok_or_else(|| ApiError::parse_error("Balance Dt missing"))?;
            Ok((mark, date, bal.amt.ccy.clone(), bal.amt.value))
        };

    let (open_mark, open_date, open_ccy, open_amt) = bal_to_fields(opening)?;
    let (close_mark, close_date, close_ccy, close_amt) = bal_to_fields(closing)?;

    // Mapping rows for opening/closing balances (before any moves)
    mb.add(
        "map-60f",
        "60F",
        "Opening Balance",
        &balance_display(&open_mark, open_date, &open_ccy, open_amt),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=OPBD] (Amt[@Ccy], CdtDbtInd, Dt/Dt)",
        "Amt",
        &format!("{} {}", open_ccy, format_mx_amount(open_amt, &open_ccy)),
        "mapped",
    );
    mb.add(
        "map-62f",
        "62F",
        "Closing Balance",
        &balance_display(&close_mark, close_date, &close_ccy, close_amt),
        "Stmt/Bal[Tp/CdOrPrtry/Cd=CLBD] (Amt[@Ccy], CdtDbtInd, Dt/Dt)",
        "Amt",
        &format!("{} {}", close_ccy, format_mx_amount(close_amt, &close_ccy)),
        "mapped",
    );

    let entries: &[Box<ReportEntry101>] = stmt.ntry.as_deref().unwrap_or(&[]);

    // Field 64 (CLAV) / 65 (FWAV) — shared by both targets
    let field_64 = clav
        .and_then(|bal| bal_to_fields(bal).ok())
        .map(|(mark, date, ccy, amt)| {
            mb.add(
                "map-64",
                "64",
                "Closing Available Balance",
                &balance_display(&mark, date, &ccy, amt),
                "Stmt/Bal[Tp/CdOrPrtry/Cd=CLAV]",
                "Amt",
                &format!("{} {}", ccy, format_mx_amount(amt, &ccy)),
                "mapped",
            );
            Field64 {
                debit_credit_mark: mark,
                value_date: date,
                currency: ccy,
                amount: amt,
            }
        });
    let mut field_65s: Vec<Field65> = Vec::new();
    for (i, bal) in fwav.iter().enumerate() {
        if let Ok((mark, date, ccy, amt)) = bal_to_fields(bal) {
            mb.add(
                &format!("map-65-{i}"),
                "65",
                "Forward Available Balance",
                &balance_display(&mark, date, &ccy, amt),
                "Stmt/Bal[Tp/CdOrPrtry/Cd=FWAV]",
                "Amt",
                &format!("{} {}", ccy, format_mx_amount(amt, &ccy)),
                "mapped",
            );
            field_65s.push(Field65 {
                debit_credit_mark: mark,
                value_date: date,
                currency: ccy,
                amount: amt,
            });
        }
    }

    if target == "MT950" {
        let field_61: Option<Vec<Field61>> = if entries.is_empty() {
            None
        } else {
            let mut lines = Vec::new();
            for (i, e) in entries.iter().enumerate() {
                lines.push(entry_to_field61(e, &mut mb, i)?);
            }
            Some(lines)
        };

        let msg = MT950 {
            field_20: Field20 {
                reference: reference.clone(),
            },
            field_25: Field25NoOption {
                authorisation: account,
            },
            field_28c,
            field_60: Field60::F(Field60F {
                debit_credit_mark: open_mark.clone(),
                value_date: open_date,
                currency: open_ccy.clone(),
                amount: open_amt,
            }),
            field_61,
            field_62: Field62::F(Field62F {
                debit_credit_mark: close_mark.clone(),
                value_date: close_date,
                currency: close_ccy.clone(),
                amount: close_amt,
            }),
            field_64,
        };

        let swift = build_swift_message_mt950(msg, "950", &sender, &receiver);
        let validation = crate::registry::to_validation_summary(&swift.validate());
        let fin = swift.to_mt_message();
        let data = serde_json::to_value(&swift)
            .map_err(|e| ApiError::internal(format!("Failed to serialize MT950 JSON: {e}")))?;
        return Ok(MxParseOutcome {
            mt_code: "MT950".to_string(),
            data,
            fin,
            validation,
            mappings: mb.mappings,
            warnings: mb.warnings,
        });
    }

    // MT940
    if entries.is_empty() {
        return Err(ApiError::parse_error(
            "camt.053 statement has no <Ntry> entries; MT940 requires at least one statement line. Retry with target_mt=MT950.",
        ));
    }
    let mut statement_lines: Vec<MT940StatementLine> = Vec::new();
    for (i, e) in entries.iter().enumerate() {
        statement_lines.push(MT940StatementLine {
            field_61: entry_to_field61(e, &mut mb, i)?,
            field_86: entry_to_field86(e, &mut mb, i),
        });
    }

    let msg = MT940 {
        field_20: Field20 {
            reference: reference.clone(),
        },
        field_21: None,
        field_25: Field25NoOption {
            authorisation: account,
        },
        field_28c,
        field_60f: Field60F {
            debit_credit_mark: open_mark,
            value_date: open_date,
            currency: open_ccy,
            amount: open_amt,
        },
        statement_lines,
        field_62f: Field62F {
            debit_credit_mark: close_mark,
            value_date: close_date,
            currency: close_ccy,
            amount: close_amt,
        },
        field_64,
        field_65: (!field_65s.is_empty()).then_some(field_65s),
    };

    let swift = build_swift_message_mt940(msg, "940", &sender, &receiver);
    let validation = crate::registry::to_validation_summary(&swift.validate());
    let fin = swift.to_mt_message();
    let data = serde_json::to_value(&swift)
        .map_err(|e| ApiError::internal(format!("Failed to serialize MT940 JSON: {e}")))?;

    Ok(MxParseOutcome {
        mt_code: "MT940".to_string(),
        data,
        fin,
        validation,
        mappings: mb.mappings,
        warnings: mb.warnings,
    })
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

fn acct_id(account: &str) -> AccountIdentification4Choice1 {
    if crate::mx::looks_like_iban(account) {
        AccountIdentification4Choice1 {
            iban: Some(account.to_string()),
            othr: None,
        }
    } else {
        AccountIdentification4Choice1 {
            iban: None,
            othr: Some(GenericAccountIdentification11 {
                id: account.to_string(),
                schme_nm: None,
                issr: None,
            }),
        }
    }
}

fn acct_id_string(id: &AccountIdentification4Choice1) -> Option<String> {
    if let Some(iban) = &id.iban {
        return Some(iban.clone());
    }
    id.othr.as_ref().map(|o| o.id.clone())
}

fn cdt_dbt(mark: &str) -> CreditDebitCode {
    if mark.starts_with('C') {
        CreditDebitCode::CodeCRDT
    } else {
        CreditDebitCode::CodeDBIT
    }
}

fn cdt_dbt_mark(code: &CreditDebitCode) -> &'static str {
    match code {
        CreditDebitCode::CodeCRDT => "C",
        CreditDebitCode::CodeDBIT => "D",
    }
}

fn balance_from_balance_fields(
    code: &str,
    debit_credit_mark: &str,
    value_date: chrono::NaiveDate,
    currency: &str,
    amount: f64,
) -> CashBalance81 {
    CashBalance81 {
        tp: BalanceType131 {
            cd_or_prtry: BalanceType10Choice1 {
                cd: Some(code.to_string()),
                prtry: None,
            },
            sub_tp: None,
        },
        cdt_line: None,
        amt: ActiveOrHistoricCurrencyAndAmount {
            ccy: currency.to_string(),
            value: amount,
        },
        cdt_dbt_ind: cdt_dbt(debit_credit_mark),
        dt: DateAndDateTime2Choice1 {
            dt: Some(date_to_mx(value_date)),
            dt_tm: None,
        },
        avlbty: None,
    }
}

fn balance_display(mark: &str, date: chrono::NaiveDate, ccy: &str, amount: f64) -> String {
    let sign = if mark.starts_with('C') {
        "CRDT"
    } else {
        "DBIT"
    };
    format!(
        "{sign} {} {} {}",
        date_to_mx(date),
        ccy,
        format_mt_amount(amount, ccy)
    )
}

fn bif61_from_bic(bic: &str) -> BranchAndFinancialInstitutionIdentification61 {
    BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: FinancialInstitutionIdentification181 {
            bicfi: Some(bic.to_string()),
            ..Default::default()
        },
        brnch_id: None,
    }
}

fn entry_from_statement_line(
    line: &MT940StatementLine,
    currency: &str,
    mb: &mut MappingBuilder,
    index: usize,
) -> ReportEntry101 {
    let f61 = &line.field_61;
    let f86_text: Option<String> = line.field_86.as_ref().map(|f86| f86.narrative.join(" "));
    entry_common(
        f61.value_date,
        f61.entry_date.as_deref(),
        &f61.debit_credit_mark,
        f61.amount,
        &f61.transaction_type,
        Some(&f61.customer_reference),
        f61.bank_reference.as_deref(),
        f86_text.as_deref(),
        currency,
        mb,
        index,
    )
}

fn entry_from_field61(
    f61: &Field61,
    currency: &str,
    mb: &mut MappingBuilder,
    index: usize,
) -> ReportEntry101 {
    entry_common(
        f61.value_date,
        f61.entry_date.as_deref(),
        &f61.debit_credit_mark,
        f61.amount,
        &f61.transaction_type,
        Some(&f61.customer_reference),
        f61.bank_reference.as_deref(),
        None,
        currency,
        mb,
        index,
    )
}

#[allow(clippy::too_many_arguments)]
fn entry_common(
    value_date: chrono::NaiveDate,
    entry_date: Option<&str>,
    debit_credit_mark: &str,
    amount: f64,
    transaction_type: &str,
    customer_reference: Option<&str>,
    bank_reference: Option<&str>,
    f86_text: Option<&str>,
    currency: &str,
    mb: &mut MappingBuilder,
    index: usize,
) -> ReportEntry101 {
    let bookg_date = entry_date.and_then(|ed| {
        if ed.len() == 4 {
            let year = value_date.format("%Y").to_string();
            chrono::NaiveDate::parse_from_str(&format!("{year}{ed}"), "%Y%m%d").ok()
        } else {
            parse_mx_date(ed).ok()
        }
    });

    let f86_ustrd = f86_text
        .map(|text| {
            let (lines, _) = wrap_mt_lines(text, 140, 1);
            lines.first().cloned().unwrap_or_default()
        })
        .filter(|s| !s.is_empty());
    let addtl = f86_text.map(|t| t.chars().take(500).collect::<String>());
    let cdt_dbt_text = if debit_credit_mark.starts_with('D') {
        "DBIT"
    } else {
        "CRDT"
    };

    mb.add(
        &format!("map-61-{index}"),
        &format!("61[{}]", index + 1),
        "Statement Line",
        &format!(
            "{} {} {} {}",
            date_to_mx(value_date),
            cdt_dbt_text,
            format_mt_amount(amount, currency),
            customer_reference.unwrap_or("")
        ),
        "Stmt/Ntry (Amt[@Ccy], CdtDbtInd, Sts/Cd=BOOK, BookgDt/Dt, ValDt/Dt, BkTxCd/Prtry/Cd, Refs/EndToEndId)",
        "Ntry",
        &format!(
            "{} {} {} {}",
            date_to_mx(value_date),
            cdt_dbt_text,
            format_mx_amount(amount, currency),
            transaction_type
        ),
        "mapped",
    );
    if let Some(text) = f86_text {
        mb.add(
            &format!("map-86-{index}"),
            "86",
            "Information to Account Owner",
            &text.chars().take(80).collect::<String>(),
            "Stmt/Ntry/AddtlNtryInf + NtryDtls/TxDtls/RmtInf/Ustrd",
            "AddtlNtryInf",
            &f86_ustrd.clone().unwrap_or_default(),
            "mapped",
        );
    }

    ReportEntry101 {
        ntry_ref: None,
        amt: ActiveOrHistoricCurrencyAndAmount {
            ccy: currency.to_string(),
            value: amount,
        },
        cdt_dbt_ind: cdt_dbt(debit_credit_mark),
        rvsl_ind: None,
        sts: EntryStatus1Choice1 {
            cd: Some(ExternalEntryStatus1Codefixed::CodeBOOK),
        },
        bookg_dt: bookg_date.map(|d| DateAndDateTime2Choice1 {
            dt: Some(date_to_mx(d)),
            dt_tm: None,
        }),
        val_dt: DateAndDateTime2Choice1 {
            dt: Some(date_to_mx(value_date)),
            dt_tm: None,
        },
        acct_svcr_ref: bank_reference.map(str::to_string),
        avlbty: None,
        bk_tx_cd: BankTransactionCodeStructure41 {
            domn: None,
            prtry: Some(ProprietaryBankTransactionCodeStructure11 {
                cd: transaction_type.to_string(),
                issr: "SWIFT".to_string(),
            }),
        },
        comssn_wvr_ind: None,
        addtl_inf_ind: None,
        amt_dtls: None,
        chrgs: None,
        tech_inpt_chanl: None,
        intrst: None,
        card_tx: None,
        ntry_dtls: Some(vec![Box::new(EntryDetails91 {
            btch: None,
            tx_dtls: Box::new(EntryTransaction101 {
                refs: TransactionReferences61 {
                    msg_id: None,
                    acct_svcr_ref: None,
                    pmt_inf_id: None,
                    instr_id: None,
                    end_to_end_id: customer_reference.map(str::to_string),
                    uetr: None,
                    tx_id: None,
                    mndt_id: None,
                    chq_nb: None,
                    clr_sys_ref: None,
                    acct_ownr_tx_id: None,
                    acct_svcr_tx_id: None,
                    mkt_infrstrctr_tx_id: None,
                    prcg_id: None,
                    prtry: None,
                },
                amt: ActiveOrHistoricCurrencyAndAmount {
                    ccy: currency.to_string(),
                    value: amount,
                },
                cdt_dbt_ind: cdt_dbt(debit_credit_mark),
                amt_dtls: None,
                avlbty: None,
                bk_tx_cd: None,
                chrgs: None,
                intrst: None,
                rltd_pties: None,
                rltd_agts: None,
                lcl_instrm: None,
                purp: None,
                rltd_rmt_inf: None,
                rmt_inf: f86_ustrd.map(|ustrd| RemittanceInformation161 {
                    ustrd: Some(ustrd),
                    strd: None,
                }),
                rltd_dts: None,
                rltd_pric: None,
                rltd_qties: None,
                fin_instrm_id: None,
                tax: None,
                rtr_inf: None,
                corp_actn: None,
                sfkpg_acct: None,
                csh_dpst: None,
                card_tx: None,
                addtl_tx_inf: None,
            }),
        })]),
        addtl_ntry_inf: addtl,
    }
}

fn entry_to_field61(
    e: &ReportEntry101,
    mb: &mut MappingBuilder,
    index: usize,
) -> Result<Field61, ApiError> {
    let value_date = e
        .val_dt
        .dt
        .as_ref()
        .or(e.val_dt.dt_tm.as_ref())
        .map(|d| parse_mx_date(d))
        .transpose()
        .map_err(|err| ApiError::parse_error(format!("Invalid Ntry ValDt: {err}")))?
        .ok_or_else(|| ApiError::parse_error("Ntry/ValDt missing"))?;
    let entry_date = e.bookg_dt.as_ref().and_then(|b| {
        b.dt.as_ref().or(b.dt_tm.as_ref()).and_then(|d| {
            parse_mx_date(d)
                .ok()
                .map(|dd| dd.format("%m%d").to_string())
        })
    });
    let debit_credit = cdt_dbt_mark(&e.cdt_dbt_ind).to_string();
    let transaction_type = e
        .bk_tx_cd
        .prtry
        .as_ref()
        .map(|p| p.cd.clone())
        .or_else(|| {
            e.bk_tx_cd
                .domn
                .as_ref()
                .map(|d| format!("{}{}", d.cd, d.fmly.cd))
        })
        .map(|t| t.chars().take(4).collect::<String>())
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| {
            mb.warn(format!(
                "Ntry[{}] has no BkTxCd; transaction type defaulted to NTRF",
                index + 1
            ));
            "NTRF".to_string()
        });
    let customer_reference = e
        .ntry_dtls
        .as_ref()
        .and_then(|dts| dts.first())
        .and_then(|d| d.tx_dtls.refs.end_to_end_id.clone())
        .or_else(|| e.acct_svcr_ref.clone())
        .map(|r| r.chars().take(16).collect::<String>())
        .unwrap_or_else(|| "NONREF".to_string());
    let bank_reference = e
        .acct_svcr_ref
        .clone()
        .map(|r| r.chars().take(16).collect::<String>());

    mb.add(
        &format!("map-61-{index}"),
        &format!("61[{}]", index + 1),
        "Statement Line",
        &format!(
            "{} {} {} {}",
            date_to_mx(value_date),
            if debit_credit == "C" { "CRDT" } else { "DBIT" },
            format_mt_amount(e.amt.value, &e.amt.ccy),
            customer_reference
        ),
        "Stmt/Ntry (Amt[@Ccy], CdtDbtInd, Sts/Cd=BOOK, BookgDt/Dt, ValDt/Dt, BkTxCd/Prtry/Cd, Refs/EndToEndId)",
        "Ntry",
        &format!(
            "{} {} {}",
            date_to_mx(value_date),
            if debit_credit == "C" { "CRDT" } else { "DBIT" },
            format_mx_amount(e.amt.value, &e.amt.ccy)
        ),
        "mapped",
    );

    Ok(Field61 {
        value_date,
        entry_date,
        debit_credit_mark: debit_credit,
        funds_code: None,
        amount: e.amt.value,
        transaction_type,
        customer_reference,
        bank_reference,
        supplementary_details: None,
    })
}

fn entry_to_field86(e: &ReportEntry101, mb: &mut MappingBuilder, index: usize) -> Option<Field86> {
    let mut parts: Vec<String> = Vec::new();
    if let Some(addtl) = &e.addtl_ntry_inf
        && !addtl.trim().is_empty()
    {
        parts.push(addtl.clone());
    }
    if let Some(dts) = &e.ntry_dtls
        && let Some(tx) = dts.first().map(|d| &d.tx_dtls)
        && let Some(rmt) = &tx.rmt_inf
        && let Some(ustrd) = &rmt.ustrd
        && !ustrd.trim().is_empty()
        && !parts.iter().any(|p| p == ustrd)
    {
        parts.push(ustrd.clone());
    }
    if parts.is_empty() {
        return None;
    }
    let joined = parts.join(" ");
    let (lines, truncated) = wrap_mt_lines(&joined, 65, 6);
    if truncated {
        mb.warn(format!(
            "Ntry[{}] additional information truncated to 6 lines x 65 characters for field 86",
            index + 1
        ));
    }
    mb.add(
        &format!("map-86-{index}"),
        "86",
        "Information to Account Owner",
        &lines.join(" / "),
        "Stmt/Ntry/AddtlNtryInf + NtryDtls/TxDtls/RmtInf/Ustrd",
        "AddtlNtryInf",
        &joined.chars().take(100).collect::<String>(),
        "mapped",
    );
    Some(Field86 { narrative: lines })
}

fn build_swift_message_mt940(
    fields: MT940,
    message_type: &str,
    sender: &str,
    receiver: &str,
) -> SwiftMessage<MT940> {
    SwiftMessage {
        basic_header: BasicHeader {
            application_id: "F".to_string(),
            service_id: "01".to_string(),
            logical_terminal: pad_bic_12(sender),
            sender_bic: sender.to_string(),
            session_number: "0000".to_string(),
            sequence_number: "000001".to_string(),
        },
        application_header: ApplicationHeader::Input(InputApplicationHeader {
            message_type: message_type.to_string(),
            destination_address: pad_bic_12(receiver),
            receiver_bic: receiver.to_string(),
            priority: "N".to_string(),
            delivery_monitoring: None,
            obsolescence_period: None,
        }),
        user_header: None,
        trailer: None,
        message_type: message_type.to_string(),
        fields,
    }
}

fn build_swift_message_mt950(
    fields: MT950,
    message_type: &str,
    sender: &str,
    receiver: &str,
) -> SwiftMessage<MT950> {
    SwiftMessage {
        basic_header: BasicHeader {
            application_id: "F".to_string(),
            service_id: "01".to_string(),
            logical_terminal: pad_bic_12(sender),
            sender_bic: sender.to_string(),
            session_number: "0000".to_string(),
            sequence_number: "000001".to_string(),
        },
        application_header: ApplicationHeader::Input(InputApplicationHeader {
            message_type: message_type.to_string(),
            destination_address: pad_bic_12(receiver),
            receiver_bic: receiver.to_string(),
            priority: "N".to_string(),
            delivery_monitoring: None,
            obsolescence_period: None,
        }),
        user_header: None,
        trailer: None,
        message_type: message_type.to_string(),
        fields,
    }
}
