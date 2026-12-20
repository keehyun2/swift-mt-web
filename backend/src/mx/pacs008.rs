//! MT103 <-> pacs.008.001.08 (FIToFICustomerCreditTransferV08) conversion.

use mx_message::document::pacs_008_001_08::{
    AccountIdentification4Choice1, BranchAndFinancialInstitutionIdentification61,
    BranchAndFinancialInstitutionIdentification62, BranchAndFinancialInstitutionIdentification63,
    CBPRAmount1, CashAccount381, ChargeBearerType1Code1, Charges71, CreditTransferTransaction391,
    FIToFICustomerCreditTransferV08, FinancialInstitutionIdentification181,
    GenericAccountIdentification11, GroupHeader931, InstructionForNextAgent11,
    PartyIdentification1352, PartyIdentification1353, PaymentIdentification71,
    PaymentTypeInformation281, PostalAddress241, RemittanceInformation161, ServiceLevel8Choice1,
    SettlementInstruction71, SettlementMethod1Code1,
};
use quick_xml::de::from_str as xml_from_str;
use swift_mt_message::fields::{
    Field20, Field23B, Field32A, Field33B, Field36, Field50A, Field50K, Field50OrderingCustomerAFK,
    Field52A, Field52OrderingInstitution, Field53A, Field53B, Field53D, Field53SenderCorrespondent,
    Field54A, Field54D, Field54ReceiverCorrespondent, Field56A, Field56C, Field56D,
    Field56Intermediary, Field57A, Field57AccountWithInstitution, Field59, Field59A,
    Field59NoOption, Field70, Field71A, Field71F, Field71G, Field72,
};
use swift_mt_message::{MT103, SwiftMessage, headers::*};

use crate::dto::{ApiError, MxFieldMapping};
use crate::mx::{
    BIZ_SVC_CORE, DEFAULT_RECEIVER_BIC, DEFAULT_SENDER_BIC, MappingBuilder, MxContext,
    MxDocumentInput, MxParseOutcome, build_envelope, date_to_mx, deterministic_uetr,
    format_mt_amount, format_mx_amount, format_mx_rate, header_parties, looks_like_iban,
    mx_datetime, mx_validation_warnings, pad_bic_12, parse_mx_date, party_from_field50,
    party_from_field52, party_from_field53, party_from_field54, party_from_field56,
    party_from_field57, party_from_field59, party_lines, serialize_app_hdr, serialize_document,
    uetr_of, wrap_mt_lines,
};

// ---------------------------------------------------------------------------
// MT103 -> pacs.008.001.08
// ---------------------------------------------------------------------------

pub fn mt103_to_pacs008(msg: &SwiftMessage<MT103>) -> (String, Vec<MxFieldMapping>, Vec<String>) {
    let mut mb = MappingBuilder::default();
    let f = &msg.fields;
    let (sender, receiver) = header_parties(msg);
    let value_date = date_to_mx(f.field_32a.value_date);
    let ctx = MxContext {
        sender: sender.clone(),
        receiver: receiver.clone(),
        msg_id: f.field_20.reference.clone(),
        cre_dt: mx_datetime(&value_date),
        msg_def: "pacs.008.001.08".to_string(),
        biz_svc: BIZ_SVC_CORE.to_string(),
    };

    // Block 1 / Block 2 mappings
    mb.add(
        "map-block1",
        "Block1",
        "Basic Header (Sender BIC)",
        &sender,
        "AppHdr/Fr + CdtTrfTxInf/InstgAgt",
        "Fr",
        &sender,
        "mapped",
    );
    mb.add(
        "map-block2",
        "Block2",
        "Application Header (Receiver BIC)",
        &receiver,
        "AppHdr/To + CdtTrfTxInf/InstdAgt",
        "To",
        &receiver,
        "mapped",
    );

    // Block 3 UETR
    let mt_uetr = uetr_of(msg);
    let uetr = match &mt_uetr {
        Some(u) => {
            mb.add(
                "map-block3-121",
                "Block3:121",
                "UETR",
                u,
                "CdtTrfTxInf/PmtId/UETR",
                "UETR",
                u,
                "mapped",
            );
            u.clone()
        }
        None => {
            let seed = format!("{}|{}|{}", f.field_20.reference, ctx.sender, ctx.receiver);
            let u = deterministic_uetr(&seed);
            mb.add_note(
                "map-block3-121",
                "Block3:121",
                "UETR",
                "",
                "CdtTrfTxInf/PmtId/UETR",
                "UETR",
                &u,
                "derived",
                Some("UETR missing in MT Block 3; deterministic placeholder generated"),
            );
            mb.warn("Block 3 UETR (:121:) missing — deterministic placeholder UETR generated for pacs.008 PmtId/UETR");
            u
        }
    };
    if let Some(flag) = msg
        .user_header
        .as_ref()
        .and_then(|u| u.validation_flag.as_ref())
    {
        mb.add_lossy_unmapped("map-block3-119", "Block3:119", "Validation Flag", flag);
    }

    // :20:
    mb.add(
        "map-20",
        "20",
        "Sender's Reference",
        &f.field_20.reference,
        "GrpHdr/MsgId + AppHdr/BizMsgIdr + CdtTrfTxInf/PmtId/InstrId + EndToEndId",
        "MsgId",
        &f.field_20.reference,
        "mapped",
    );

    // :23B: -> PmtTpInf/SvcLvl/Cd
    let (svc_cd, svc_note) = bank_op_code_to_svc_level(&f.field_23b.instruction_code);
    mb.add_note(
        "map-23b",
        "23B",
        "Bank Operation Code",
        &f.field_23b.instruction_code,
        "CdtTrfTxInf/PmtTpInf/SvcLvl/Cd",
        "Cd",
        svc_cd.as_deref().unwrap_or(""),
        "derived",
        Some(&svc_note),
    );

    // :32A: -> IntrBkSttlmAmt + IntrBkSttlmDt
    mb.add(
        "map-32a",
        "32A",
        "Value Date/Currency/Amount",
        &format!(
            "{} {} {}",
            value_date,
            f.field_32a.currency,
            format_mt_amount(f.field_32a.amount, &f.field_32a.currency)
        ),
        "CdtTrfTxInf/IntrBkSttlmAmt[@Ccy] + IntrBkSttlmDt",
        "IntrBkSttlmAmt",
        &format!(
            "{} {}",
            f.field_32a.currency,
            format_mx_amount(f.field_32a.amount, &f.field_32a.currency)
        ),
        "mapped",
    );

    // :33B: -> InstdAmt
    if let Some(ref f33b) = f.field_33b {
        mb.add(
            "map-33b",
            "33B",
            "Currency/Instructed Amount",
            &format!(
                "{} {}",
                f33b.currency,
                format_mt_amount(f33b.amount, &f33b.currency)
            ),
            "CdtTrfTxInf/InstdAmt[@Ccy]",
            "InstdAmt",
            &format!(
                "{} {}",
                f33b.currency,
                format_mx_amount(f33b.amount, &f33b.currency)
            ),
            "mapped",
        );
    }

    // :36: -> XchgRate
    if let Some(ref f36) = f.field_36 {
        mb.add(
            "map-36",
            "36",
            "Exchange Rate",
            &format_mx_rate(f36.rate),
            "CdtTrfTxInf/XchgRate",
            "XchgRate",
            &format_mx_rate(f36.rate),
            "mapped",
        );
    }

    // :50: -> Dbtr / DbtrAcct
    let party50 = party_from_field50(&f.field_50);
    mb.add(
        "map-50",
        mt_tag_50(&f.field_50),
        "Ordering Customer",
        &party_display(&party50),
        "CdtTrfTxInf/Dbtr (Nm, PstlAdr/AdrLine) + DbtrAcct/Id",
        "Dbtr",
        &party_display(&party50),
        "mapped",
    );

    // :52: -> DbtrAgt
    let mut dbtr_agt_bic: Option<String> = None;
    if let Some(ref f52) = f.field_52 {
        let p = party_from_field52(f52);
        dbtr_agt_bic = p.bic.clone();
        mb.add(
            "map-52",
            mt_tag_52(f52),
            "Ordering Institution",
            &party_display(&p),
            "CdtTrfTxInf/DbtrAgt/FinInstnId",
            "DbtrAgt",
            &party_display(&p),
            "mapped",
        );
    }
    if dbtr_agt_bic.is_none()
        && let Some(bic) = &party50.bic
    {
        dbtr_agt_bic = Some(bic.clone());
        mb.add_note(
            "map-50-agt",
            mt_tag_50(&f.field_50),
            "Ordering Customer (bank BIC)",
            bic,
            "CdtTrfTxInf/DbtrAgt/FinInstnId/BICFI",
            "BICFI",
            bic,
            "derived",
            Some("Field 52a absent; ordering customer's bank taken from field 50a option A"),
        );
    }
    let dbtr_agt_final = dbtr_agt_bic.unwrap_or_else(|| {
        mb.add_note(
            "map-52-fallback",
            "52",
            "Ordering Institution",
            "",
            "CdtTrfTxInf/DbtrAgt/FinInstnId/BICFI",
            "BICFI",
            &ctx.sender,
            "derived",
            Some("Field 52a absent; sender BIC used as debtor agent"),
        );
        ctx.sender.clone()
    });

    // :53: -> GrpHdr/SttlmInf
    if let Some(ref f53) = f.field_53 {
        let p = party_from_field53(f53);
        mb.add(
            "map-53",
            mt_tag_53(f53),
            "Sender's Correspondent",
            &party_display(&p),
            "GrpHdr/SttlmInf/SttlmAcct (+ InstgRmbrsmntAgt)",
            "SttlmAcct",
            &party_display(&p),
            "mapped",
        );
    }

    // :54: lossy
    if let Some(ref f54) = f.field_54 {
        let p = party_from_field54(f54);
        mb.add_lossy_unmapped(
            "map-54",
            mt_tag_54(f54),
            "Receiver's Correspondent",
            &party_display(&p),
        );
    }

    // :56: -> IntrmyAgt1
    if let Some(ref f56) = f.field_56 {
        let p = party_from_field56(f56);
        mb.add(
            "map-56",
            mt_tag_56(f56),
            "Intermediary Institution",
            &party_display(&p),
            "CdtTrfTxInf/IntrmyAgt1/FinInstnId",
            "IntrmyAgt1",
            &party_display(&p),
            "mapped",
        );
    }

    // :57: -> CdtrAgt
    let mut cdtr_agt_bic: Option<String> = None;
    if let Some(ref f57) = f.field_57 {
        let p = party_from_field57(f57);
        cdtr_agt_bic = p.bic.clone();
        mb.add(
            "map-57",
            mt_tag_57(f57),
            "Account With Institution",
            &party_display(&p),
            "CdtTrfTxInf/CdtrAgt/FinInstnId",
            "CdtrAgt",
            &party_display(&p),
            "mapped",
        );
    }

    // :59: -> Cdtr / CdtrAcct
    let party59 = party_from_field59(&f.field_59);
    mb.add(
        "map-59",
        mt_tag_59(&f.field_59),
        "Beneficiary Customer",
        &party_display(&party59),
        "CdtTrfTxInf/Cdtr (Nm, PstlAdr/AdrLine) + CdtrAcct/Id",
        "Cdtr",
        &party_display(&party59),
        "mapped",
    );
    if cdtr_agt_bic.is_none()
        && let Some(bic) = &party59.bic
    {
        cdtr_agt_bic = Some(bic.clone());
        mb.add_note(
            "map-59-agt",
            mt_tag_59(&f.field_59),
            "Beneficiary Customer (bank BIC)",
            bic,
            "CdtTrfTxInf/CdtrAgt/FinInstnId/BICFI",
            "BICFI",
            bic,
            "derived",
            Some("Field 57a absent; beneficiary's bank taken from field 59a option A"),
        );
    }
    let cdtr_agt_final = cdtr_agt_bic.unwrap_or_else(|| {
        mb.add_note(
            "map-57-fallback",
            "57",
            "Account With Institution",
            "",
            "CdtTrfTxInf/CdtrAgt/FinInstnId/BICFI",
            "BICFI",
            &ctx.receiver,
            "derived",
            Some("Field 57a absent; receiver BIC used as creditor agent"),
        );
        ctx.receiver.clone()
    });

    // :70: -> RmtInf/Ustrd
    if let Some(ref f70) = f.field_70 {
        let joined = f70.narrative.join(" ");
        let (ustrd_lines, truncated) = wrap_mt_lines(&joined, 140, 1);
        let ustrd_text = ustrd_lines.first().cloned().unwrap_or_default();
        if truncated {
            mb.warn("Field 70 remittance information truncated to 140 characters for RmtInf/Ustrd");
        }
        mb.add(
            "map-70",
            "70",
            "Remittance Information",
            &f70.narrative.join(" / "),
            "CdtTrfTxInf/RmtInf/Ustrd",
            "Ustrd",
            &ustrd_text,
            "mapped",
        );
    }

    // :71A: -> ChrgBr
    let chrg_br = match f.field_71a.code.as_str() {
        "OUR" => ChargeBearerType1Code1::CodeDEBT,
        "BEN" => ChargeBearerType1Code1::CodeCRED,
        _ => ChargeBearerType1Code1::CodeSHAR,
    };
    mb.add(
        "map-71a",
        "71A",
        "Details of Charges",
        &f.field_71a.code,
        "CdtTrfTxInf/ChrgBr",
        "ChrgBr",
        charge_bearer_code(&chrg_br),
        "mapped",
    );

    // :71F: / :71G: -> ChrgsInf
    let mut chrgs_inf: Vec<Charges71> = Vec::new();
    if let Some(ref f71f_list) = f.field_71f {
        for (i, f71f) in f71f_list.iter().enumerate() {
            chrgs_inf.push(Charges71 {
                amt: CBPRAmount1 {
                    ccy: f71f.currency.clone(),
                    value: f71f.amount,
                },
                agt: bif61_from_bic(&sender),
            });
            mb.add_note(
                &format!("map-71f-{i}"),
                "71F",
                "Sender's Charges",
                &format!(
                    "{} {}",
                    f71f.currency,
                    format_mt_amount(f71f.amount, &f71f.currency)
                ),
                "CdtTrfTxInf/ChrgsInf/Amt[@Ccy]",
                "Amt",
                &format!(
                    "{} {}",
                    f71f.currency,
                    format_mx_amount(f71f.amount, &f71f.currency)
                ),
                "derived",
                Some("Charge agent derived from sender BIC"),
            );
        }
    }
    if let Some(ref f71g) = f.field_71g {
        chrgs_inf.push(Charges71 {
            amt: CBPRAmount1 {
                ccy: f71g.currency.clone(),
                value: f71g.amount,
            },
            agt: bif61_from_bic(&receiver),
        });
        mb.add_note(
            "map-71g",
            "71G",
            "Receiver's Charges",
            &format!(
                "{} {}",
                f71g.currency,
                format_mt_amount(f71g.amount, &f71g.currency)
            ),
            "CdtTrfTxInf/ChrgsInf/Amt[@Ccy]",
            "Amt",
            &format!(
                "{} {}",
                f71g.currency,
                format_mx_amount(f71g.amount, &f71g.currency)
            ),
            "derived",
            Some("Charge agent derived from receiver BIC"),
        );
    }

    // :72: -> one InstrForNxtAgt/InstrInf per line (each MT 72 line is <= 35 chars)
    let mut instr_inf: Option<Vec<InstructionForNextAgent11>> = None;
    if let Some(ref f72) = f.field_72 {
        mb.add(
            "map-72",
            "72",
            "Sender to Receiver Information",
            &f72.information.join(" / "),
            "CdtTrfTxInf/InstrForNxtAgt/InstrInf",
            "InstrInf",
            &f72.information.join(" / "),
            "mapped",
        );
        instr_inf = Some(
            f72.information
                .iter()
                .map(|line| InstructionForNextAgent11 {
                    instr_inf: Some(line.chars().take(140).collect()),
                })
                .collect(),
        );
    }

    // Lossy unmapped fields
    if let Some(ref f13c) = f.field_13c {
        mb.add_lossy_unmapped("map-13c", "13C", "Time Indication", &f13c.len().to_string());
    }
    if let Some(ref f23e) = f.field_23e {
        let codes: Vec<&str> = f23e.iter().map(|e| e.instruction_code.as_str()).collect();
        mb.add_lossy_unmapped("map-23e", "23E", "Instruction Codes", &codes.join(", "));
    }
    if let Some(ref f26t) = f.field_26t {
        mb.add_lossy_unmapped("map-26t", "26T", "Transaction Type Code", &f26t.type_code);
    }
    if let Some(ref f51a) = f.field_51a {
        mb.add_lossy_unmapped("map-51a", "51A", "Instructing Institution", &f51a.bic);
    }
    if let Some(ref f55) = f.field_55 {
        mb.add_lossy_unmapped(
            "map-55",
            "55",
            "Third Reimbursement Institution",
            mt_tag_55(f55),
        );
    }
    if f.field_77b.is_some() {
        mb.add_lossy_unmapped("map-77b", "77B", "Regulatory Reporting", "");
    }
    if f.field_77t.is_some() {
        mb.add_lossy_unmapped("map-77t", "77T", "Envelope Contents", "");
    }

    // ------------------------------------------------------------------
    // Build the typed pacs.008 model
    // ------------------------------------------------------------------
    let dbtr_acct = party50.party_id.as_ref().map(|acct| account_cash(acct));
    let cdtr_acct = party59.party_id.as_ref().map(|acct| account_cash(acct));

    let mut rmt_ustrd = None;
    if let Some(ref f70) = f.field_70 {
        let joined = f70.narrative.join(" ");
        let (lines, _) = wrap_mt_lines(&joined, 140, 1);
        rmt_ustrd = Some(RemittanceInformation161 {
            ustrd: Some(lines.first().cloned().unwrap_or_default()),
            strd: None,
        });
    }

    let doc = FIToFICustomerCreditTransferV08 {
        grp_hdr: GroupHeader931 {
            msg_id: ctx.msg_id.clone(),
            cre_dt_tm: ctx.cre_dt.clone(),
            nb_of_txs: Default::default(),
            sttlm_inf: sttlm_instruction(f.field_53.as_ref()),
        },
        cdt_trf_tx_inf: CreditTransferTransaction391 {
            pmt_id: PaymentIdentification71 {
                instr_id: f.field_20.reference.clone(),
                end_to_end_id: f.field_20.reference.clone(),
                tx_id: None,
                uetr,
                clr_sys_ref: None,
            },
            pmt_tp_inf: svc_cd.map(|cd| PaymentTypeInformation281 {
                instr_prty: None,
                clr_chanl: None,
                svc_lvl: Some(vec![ServiceLevel8Choice1 {
                    cd: Some(cd),
                    prtry: None,
                }]),
                lcl_instrm: None,
                ctgy_purp: None,
            }),
            intr_bk_sttlm_amt: CBPRAmount1 {
                ccy: f.field_32a.currency.clone(),
                value: f.field_32a.amount,
            },
            intr_bk_sttlm_dt: value_date,
            sttlm_prty: None,
            sttlm_tm_indctn: None,
            sttlm_tm_req: None,
            instd_amt: f.field_33b.as_ref().map(|f33b| CBPRAmount1 {
                ccy: f33b.currency.clone(),
                value: f33b.amount,
            }),
            xchg_rate: f.field_36.as_ref().map(|f36| f36.rate),
            chrg_br,
            chrgs_inf: (!chrgs_inf.is_empty()).then_some(chrgs_inf),
            prvs_instg_agt1: None,
            prvs_instg_agt1_acct: None,
            prvs_instg_agt2: None,
            prvs_instg_agt2_acct: None,
            prvs_instg_agt3: None,
            prvs_instg_agt3_acct: None,
            instg_agt: bif62_from_bic(&ctx.sender),
            instd_agt: bif62_from_bic(&ctx.receiver),
            intrmy_agt1: f
                .field_56
                .as_ref()
                .map(|f56| bif61_from_party(&party_from_field56(f56))),
            intrmy_agt1_acct: None,
            intrmy_agt2: None,
            intrmy_agt2_acct: None,
            intrmy_agt3: None,
            intrmy_agt3_acct: None,
            ultmt_dbtr: None,
            initg_pty: None,
            dbtr: party_to_party(&party50),
            dbtr_acct,
            dbtr_agt: bif61_from_bic(&dbtr_agt_final),
            dbtr_agt_acct: None,
            cdtr_agt: BranchAndFinancialInstitutionIdentification63 {
                fin_instn_id: FinancialInstitutionIdentification181 {
                    bicfi: Some(cdtr_agt_final),
                    ..Default::default()
                },
                brnch_id: None,
            },
            cdtr_agt_acct: None,
            cdtr: party_to_party1353(&party59),
            cdtr_acct,
            ultmt_cdtr: None,
            instr_for_cdtr_agt: None,
            instr_for_nxt_agt: instr_inf,
            purp: None,
            rgltry_rptg: None,
            rltd_rmt_inf: None,
            rmt_inf: rmt_ustrd,
        },
    };

    let app_hdr = ctx.build_app_hdr();
    let mut warnings = mb.warnings.clone();
    warnings.extend(mx_validation_warnings(&doc, "Document"));
    warnings.extend(mx_validation_warnings(&app_hdr, "AppHdr"));

    let doc_xml = serialize_document(&doc, "FIToFICustomerCreditTransferV08", "FIToFICstmrCdtTrf")
        .expect("document serialization cannot fail after rename");
    let hdr_xml = serialize_app_hdr(&app_hdr).expect("AppHdr serialization cannot fail");
    let xml = build_envelope(&hdr_xml, &doc_xml, &ctx.document_namespace())
        .expect("envelope XML is well-formed");

    (xml, mb.mappings, warnings)
}

// ---------------------------------------------------------------------------
// pacs.008.001.08 -> MT103
// ---------------------------------------------------------------------------

pub fn pacs008_to_mt103(input: &MxDocumentInput) -> Result<MxParseOutcome, ApiError> {
    let doc: FIToFICustomerCreditTransferV08 = xml_from_str(&input.inner_xml)
        .map_err(|e| ApiError::parse_error(format!("Invalid pacs.008 Document: {e}")))?;
    let mut mb = MappingBuilder::default();
    let tx = &doc.cdt_trf_tx_inf;
    let grp = &doc.grp_hdr;

    let (sender, receiver) = derive_parties(
        input,
        Some(tx.instg_agt.fin_instn_id.bicfi.as_str()),
        Some(tx.instd_agt.fin_instn_id.bicfi.as_str()),
        &mut mb,
    );

    // :20:
    let reference = if !grp.msg_id.is_empty() {
        grp.msg_id.clone()
    } else {
        tx.pmt_id.instr_id.clone()
    };
    mb.add(
        "map-20",
        "20",
        "Sender's Reference",
        &reference,
        "GrpHdr/MsgId + CdtTrfTxInf/PmtId/InstrId",
        "MsgId",
        &grp.msg_id,
        "mapped",
    );

    // :32A:
    let value_date = parse_mx_date(&tx.intr_bk_sttlm_dt)
        .map_err(|e| ApiError::parse_error(format!("Invalid IntrBkSttlmDt: {e}")))?;
    let field_32a = Field32A {
        value_date,
        currency: tx.intr_bk_sttlm_amt.ccy.clone(),
        amount: tx.intr_bk_sttlm_amt.value,
    };
    mb.add(
        "map-32a",
        "32A",
        "Value Date/Currency/Amount",
        &format!(
            "{} {} {}",
            date_to_mx(field_32a.value_date),
            field_32a.currency,
            format_mt_amount(field_32a.amount, &field_32a.currency)
        ),
        "CdtTrfTxInf/IntrBkSttlmAmt + IntrBkSttlmDt",
        "IntrBkSttlmAmt",
        &format!(
            "{} {}",
            tx.intr_bk_sttlm_amt.ccy,
            format_mx_amount(tx.intr_bk_sttlm_amt.value, &tx.intr_bk_sttlm_amt.ccy)
        ),
        "mapped",
    );

    // :23B:
    let svc_cd = tx
        .pmt_tp_inf
        .as_ref()
        .and_then(|tp| tp.svc_lvl.as_ref())
        .and_then(|levels| levels.first())
        .and_then(|lvl| lvl.cd.clone().or_else(|| lvl.prtry.clone()));
    let (op_code, op_note) = svc_level_to_bank_op_code(svc_cd.as_deref());
    mb.add_note(
        "map-23b",
        "23B",
        "Bank Operation Code",
        &op_code,
        "CdtTrfTxInf/PmtTpInf/SvcLvl",
        "SvcLvl",
        svc_cd.as_deref().unwrap_or(""),
        "derived",
        Some(&op_note),
    );

    // :33B:
    let field_33b = tx.instd_amt.as_ref().map(|amt| {
        mb.add(
            "map-33b",
            "33B",
            "Currency/Instructed Amount",
            &format!("{} {}", amt.ccy, format_mt_amount(amt.value, &amt.ccy)),
            "CdtTrfTxInf/InstdAmt[@Ccy]",
            "InstdAmt",
            &format!("{} {}", amt.ccy, format_mx_amount(amt.value, &amt.ccy)),
            "mapped",
        );
        Field33B {
            currency: amt.ccy.clone(),
            amount: amt.value,
        }
    });

    // :36:
    let field_36 = tx.xchg_rate.map(|rate| {
        mb.add(
            "map-36",
            "36",
            "Exchange Rate",
            &format_mx_rate(rate),
            "CdtTrfTxInf/XchgRate",
            "XchgRate",
            &format_mx_rate(rate),
            "mapped",
        );
        Field36 { rate }
    });

    // UETR
    let uetr = if tx.pmt_id.uetr.is_empty() {
        None
    } else {
        mb.add(
            "map-block3-121",
            "Block3:121",
            "UETR",
            &tx.pmt_id.uetr,
            "CdtTrfTxInf/PmtId/UETR",
            "UETR",
            &tx.pmt_id.uetr,
            "mapped",
        );
        Some(tx.pmt_id.uetr.clone())
    };

    // :50: / :52:
    let dbtr_name = tx.dbtr.nm.clone().filter(|n| !n.trim().is_empty());
    let dbtr_addr: Vec<String> = tx
        .dbtr
        .pstl_adr
        .as_ref()
        .and_then(|p| p.adr_line.clone())
        .unwrap_or_default();
    let dbtr_acct_str = tx.dbtr_acct.as_ref().and_then(read_cash_account);
    let dbtr_agt_bic = tx
        .dbtr_agt
        .fin_instn_id
        .bicfi
        .clone()
        .filter(|b| !b.is_empty());

    let (field_50, field_52) = if dbtr_name.is_none() && dbtr_addr.is_empty() {
        // 50a option A shape: account + ordering customer's bank
        match &dbtr_agt_bic {
            Some(bic) => {
                mb.add(
                    "map-50",
                    "50A",
                    "Ordering Customer",
                    &dbtr_acct_str.clone().unwrap_or_default(),
                    "CdtTrfTxInf/DbtrAcct + DbtrAgt",
                    "DbtrAcct",
                    &dbtr_acct_str.clone().unwrap_or_default(),
                    "mapped",
                );
                (
                    Field50OrderingCustomerAFK::A(Field50A {
                        party_identifier: dbtr_acct_str,
                        bic: bic.clone(),
                    }),
                    None,
                )
            }
            None => (
                Field50OrderingCustomerAFK::K(Field50K {
                    account: dbtr_acct_str,
                    name_and_address: party_lines(None, dbtr_addr),
                }),
                None,
            ),
        }
    } else {
        mb.add(
            "map-50",
            "50K",
            "Ordering Customer",
            &dbtr_name.clone().unwrap_or_default(),
            "CdtTrfTxInf/Dbtr (Nm, PstlAdr/AdrLine)",
            "Dbtr",
            &dbtr_name.clone().unwrap_or_default(),
            "mapped",
        );
        if let Some(acct) = &dbtr_acct_str {
            mb.add(
                "map-50-acct",
                "50K",
                "Ordering Customer Account",
                acct,
                "CdtTrfTxInf/DbtrAcct/Id",
                "Id",
                acct,
                "mapped",
            );
        }
        let field_52 = dbtr_agt_bic.as_ref().map(|bic| {
            mb.add(
                "map-52",
                "52A",
                "Ordering Institution",
                bic,
                "CdtTrfTxInf/DbtrAgt/FinInstnId/BICFI",
                "BICFI",
                bic,
                "mapped",
            );
            Field52OrderingInstitution::A(Field52A {
                party_identifier: None,
                bic: bic.clone(),
            })
        });
        (
            Field50OrderingCustomerAFK::K(Field50K {
                account: dbtr_acct_str,
                name_and_address: party_lines(dbtr_name, dbtr_addr),
            }),
            field_52,
        )
    };

    // :53:
    let field_53 = sttlm_to_field53(&grp.sttlm_inf, &mut mb);
    // :54:
    let field_54 = rmbrsmnt_to_field54(grp.sttlm_inf.instd_rmbrsmnt_agt.as_ref(), &mut mb);
    // :56:
    let field_56: Option<Field56Intermediary> = tx.intrmy_agt1.as_ref().and_then(|agt| {
        let f56 = agent_to_field56(agt);
        if let Some(ref f) = f56 {
            mb.add(
                "map-56",
                tag_of_56(f),
                "Intermediary Institution",
                &field56_display(f),
                "CdtTrfTxInf/IntrmyAgt1/FinInstnId",
                "IntrmyAgt1",
                &field56_display(f),
                "mapped",
            );
        }
        f56
    });

    // :57: / :59:
    let cdtr_name = tx.cdtr.nm.clone().filter(|n| !n.trim().is_empty());
    let cdtr_addr: Vec<String> = tx
        .cdtr
        .pstl_adr
        .as_ref()
        .and_then(|p| p.adr_line.clone())
        .unwrap_or_default();
    let cdtr_acct_str = tx.cdtr_acct.as_ref().and_then(read_cash_account);
    let cdtr_agt_bic = tx
        .cdtr_agt
        .fin_instn_id
        .bicfi
        .clone()
        .filter(|b| !b.is_empty());

    let (field_59, field_57) = if cdtr_name.is_none() && cdtr_addr.is_empty() {
        match &cdtr_agt_bic {
            Some(bic) => {
                mb.add(
                    "map-59",
                    "59A",
                    "Beneficiary Customer",
                    &cdtr_acct_str.clone().unwrap_or_default(),
                    "CdtTrfTxInf/CdtrAcct + CdtrAgt",
                    "CdtrAcct",
                    &cdtr_acct_str.clone().unwrap_or_default(),
                    "mapped",
                );
                (
                    Field59::A(Field59A {
                        account: cdtr_acct_str,
                        bic: bic.clone(),
                    }),
                    None,
                )
            }
            None => (
                Field59::NoOption(Field59NoOption {
                    account: cdtr_acct_str,
                    name_and_address: party_lines(None, cdtr_addr),
                }),
                None,
            ),
        }
    } else {
        mb.add(
            "map-59",
            "59",
            "Beneficiary Customer",
            &cdtr_name.clone().unwrap_or_default(),
            "CdtTrfTxInf/Cdtr (Nm, PstlAdr/AdrLine)",
            "Cdtr",
            &cdtr_name.clone().unwrap_or_default(),
            "mapped",
        );
        if let Some(acct) = &cdtr_acct_str {
            mb.add(
                "map-59-acct",
                "59",
                "Beneficiary Account",
                acct,
                "CdtTrfTxInf/CdtrAcct/Id",
                "Id",
                acct,
                "mapped",
            );
        }
        let field_57 = cdtr_agt_bic.as_ref().map(|bic| {
            mb.add(
                "map-57",
                "57A",
                "Account With Institution",
                bic,
                "CdtTrfTxInf/CdtrAgt/FinInstnId/BICFI",
                "BICFI",
                bic,
                "mapped",
            );
            Field57AccountWithInstitution::A(Field57A {
                party_identifier: None,
                bic: bic.clone(),
            })
        });
        (
            Field59::NoOption(Field59NoOption {
                account: cdtr_acct_str,
                name_and_address: party_lines(cdtr_name, cdtr_addr),
            }),
            field_57,
        )
    };

    // :70:
    let field_70 = tx
        .rmt_inf
        .as_ref()
        .and_then(|r| r.ustrd.clone())
        .filter(|u| !u.trim().is_empty())
        .map(|ustrd| {
            let (lines, truncated) = wrap_mt_lines(&ustrd, 35, 4);
            if truncated {
                mb.warn("RmtInf/Ustrd truncated to 4 lines x 35 characters for field 70");
            }
            mb.add(
                "map-70",
                "70",
                "Remittance Information",
                &lines.join(" / "),
                "CdtTrfTxInf/RmtInf/Ustrd",
                "Ustrd",
                &ustrd,
                "mapped",
            );
            Field70 { narrative: lines }
        });

    // :71A:
    let chrg_br_code = match tx.chrg_br {
        ChargeBearerType1Code1::CodeDEBT => "OUR",
        ChargeBearerType1Code1::CodeCRED => "BEN",
        ChargeBearerType1Code1::CodeSHAR => "SHA",
    };
    mb.add(
        "map-71a",
        "71A",
        "Details of Charges",
        chrg_br_code,
        "CdtTrfTxInf/ChrgBr",
        "ChrgBr",
        charge_bearer_code(&tx.chrg_br),
        "mapped",
    );

    // :71F: / :71G:
    let mut field_71f: Vec<Field71F> = Vec::new();
    let mut field_71g: Option<Field71G> = None;
    if let Some(ref chrgs) = tx.chrgs_inf {
        for (i, chg) in chrgs.iter().enumerate() {
            let agt_bic = chg.agt.fin_instn_id.bicfi.clone().unwrap_or_default();
            let to_g = agt_bic == receiver && chrg_br_code == "OUR" && field_71g.is_none();
            if to_g {
                mb.add_note(
                    "map-71g",
                    "71G",
                    "Receiver's Charges",
                    &format!(
                        "{} {}",
                        chg.amt.ccy,
                        format_mt_amount(chg.amt.value, &chg.amt.ccy)
                    ),
                    "CdtTrfTxInf/ChrgsInf/Amt[@Ccy]",
                    "Amt",
                    &format!(
                        "{} {}",
                        chg.amt.ccy,
                        format_mx_amount(chg.amt.value, &chg.amt.ccy)
                    ),
                    "derived",
                    Some("Charge agent matches receiver BIC and ChrgBr is DEBT"),
                );
                field_71g = Some(Field71G {
                    currency: chg.amt.ccy.clone(),
                    amount: chg.amt.value,
                });
            } else {
                mb.add_note(
                    &format!("map-71f-{i}"),
                    "71F",
                    "Sender's Charges",
                    &format!(
                        "{} {}",
                        chg.amt.ccy,
                        format_mt_amount(chg.amt.value, &chg.amt.ccy)
                    ),
                    "CdtTrfTxInf/ChrgsInf/Amt[@Ccy]",
                    "Amt",
                    &format!(
                        "{} {}",
                        chg.amt.ccy,
                        format_mx_amount(chg.amt.value, &chg.amt.ccy)
                    ),
                    "derived",
                    Some("ChrgsInf carries no CdtDbtInd; mapped to 71F"),
                );
                field_71f.push(Field71F {
                    currency: chg.amt.ccy.clone(),
                    amount: chg.amt.value,
                });
            }
        }
    }

    // :72:
    let field_72 = tx.instr_for_nxt_agt.as_ref().map(|instrs| {
        let lines: Vec<String> = instrs
            .iter()
            .filter_map(|i| i.instr_inf.clone())
            .map(|inf| inf.chars().take(35).collect::<String>())
            .collect();
        mb.add(
            "map-72",
            "72",
            "Sender to Receiver Information",
            &lines.join(" / "),
            "CdtTrfTxInf/InstrForNxtAgt/InstrInf",
            "InstrInf",
            &lines.join(" / "),
            "mapped",
        );
        Field72 { information: lines }
    });

    // Build the typed MT103
    let msg = MT103 {
        field_20: Field20 {
            reference: reference.clone(),
        },
        field_23b: Field23B {
            instruction_code: op_code,
        },
        field_32a,
        field_50,
        field_59,
        field_71a: Field71A {
            code: chrg_br_code.to_string(),
        },
        field_13c: None,
        field_23e: None,
        field_26t: None,
        field_33b,
        field_36,
        field_51a: None,
        field_52,
        field_53,
        field_54,
        field_55: None,
        field_56,
        field_57,
        field_70,
        field_71f: (!field_71f.is_empty()).then_some(field_71f),
        field_71g,
        field_72,
        field_77b: None,
        field_77t: None,
    };

    let swift = build_swift_message(msg, "103", &sender, &receiver, uetr);
    let validation = crate::registry::to_validation_summary(&swift.validate());
    let fin = swift.to_mt_message();
    let data = serde_json::to_value(&swift)
        .map_err(|e| ApiError::internal(format!("Failed to serialize MT103 JSON: {e}")))?;

    Ok(MxParseOutcome {
        mt_code: "MT103".to_string(),
        data,
        fin,
        validation,
        mappings: mb.mappings,
        warnings: mb.warnings,
    })
}

// ---------------------------------------------------------------------------
// Shared helpers for pacs.008
// ---------------------------------------------------------------------------

pub(crate) fn bank_op_code_to_svc_level(code: &str) -> (Option<String>, String) {
    match code {
        "CRED" => (
            Some("G001".to_string()),
            "MT 23B CRED mapped to CBPR+ service level G001".to_string(),
        ),
        "CRTS" => (
            Some("G004".to_string()),
            "MT 23B CRTS mapped to CBPR+ service level G004".to_string(),
        ),
        "SPRI" | "SSTD" | "SPAY" => (
            Some("G000".to_string()),
            format!("MT 23B {code} (STP) mapped to CBPR+ service level G000"),
        ),
        other => (
            Some(other.to_string()),
            format!(
                "MT 23B '{other}' has no standard CBPR+ service level; value carried as SvcLvl/Cd"
            ),
        ),
    }
}

pub(crate) fn svc_level_to_bank_op_code(svc: Option<&str>) -> (String, String) {
    match svc {
        Some("G001") => (
            "CRED".to_string(),
            "SvcLvl G001 mapped to MT 23B CRED".to_string(),
        ),
        Some("G004") => (
            "CRTS".to_string(),
            "SvcLvl G004 mapped to MT 23B CRTS".to_string(),
        ),
        Some("G000") => (
            "SPRI".to_string(),
            "SvcLvl G000 (STP) mapped to MT 23B SPRI".to_string(),
        ),
        Some(code) if ["CRED", "CRTS", "SPAY", "SPRI", "SSTD"].contains(&code) => (
            code.to_string(),
            "SvcLvl value used directly as MT 23B code".to_string(),
        ),
        Some(other) => (
            "CRED".to_string(),
            format!("SvcLvl '{other}' has no MT 23B equivalent; defaulted to CRED"),
        ),
        None => (
            "CRED".to_string(),
            "PmtTpInf/SvcLvl absent; MT 23B defaulted to CRED".to_string(),
        ),
    }
}

pub(crate) fn charge_bearer_code(code: &ChargeBearerType1Code1) -> &'static str {
    match code {
        ChargeBearerType1Code1::CodeDEBT => "DEBT",
        ChargeBearerType1Code1::CodeCRED => "CRED",
        ChargeBearerType1Code1::CodeSHAR => "SHAR",
    }
}

pub(crate) fn bif61_from_bic(bic: &str) -> BranchAndFinancialInstitutionIdentification61 {
    BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: FinancialInstitutionIdentification181 {
            bicfi: Some(bic.to_string()),
            ..Default::default()
        },
    }
}

pub(crate) fn bif62_from_bic(bic: &str) -> BranchAndFinancialInstitutionIdentification62 {
    BranchAndFinancialInstitutionIdentification62 {
        fin_instn_id:
            mx_message::document::pacs_008_001_08::FinancialInstitutionIdentification182 {
                bicfi: bic.to_string(),
                ..Default::default()
            },
    }
}

pub(crate) fn bif61_from_party(
    p: &crate::mx::PartyInfo,
) -> BranchAndFinancialInstitutionIdentification61 {
    let clr_sys = if p.bic.is_none() {
        p.party_id.clone().map(|id| {
            mx_message::document::pacs_008_001_08::ClearingSystemMemberIdentification21 {
                clr_sys_id:
                    mx_message::document::pacs_008_001_08::ClearingSystemIdentification2Choice1 {
                        cd: None,
                    },
                mmb_id: id,
            }
        })
    } else {
        None
    };
    let pstl = (!p.addr_lines.is_empty()).then(|| PostalAddress241 {
        adr_line: Some(p.addr_lines.clone()),
        ..Default::default()
    });
    BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: FinancialInstitutionIdentification181 {
            bicfi: p.bic.clone(),
            clr_sys_mmb_id: clr_sys,
            lei: None,
            nm: p.name.clone(),
            pstl_adr: pstl,
        },
    }
}

pub(crate) fn party_to_party(p: &crate::mx::PartyInfo) -> PartyIdentification1352 {
    PartyIdentification1352 {
        nm: p.name.clone(),
        pstl_adr: (!p.addr_lines.is_empty()).then(|| PostalAddress241 {
            adr_line: Some(p.addr_lines.clone()),
            ..Default::default()
        }),
        id: None,
        ctry_of_res: None,
    }
}

pub(crate) fn party_to_party1353(p: &crate::mx::PartyInfo) -> PartyIdentification1353 {
    PartyIdentification1353 {
        nm: p.name.clone(),
        pstl_adr: (!p.addr_lines.is_empty()).then(|| PostalAddress241 {
            adr_line: Some(p.addr_lines.clone()),
            ..Default::default()
        }),
        id: None,
        ctry_of_res: None,
    }
}

pub(crate) fn account_cash(account: &str) -> CashAccount381 {
    let id = if looks_like_iban(account) {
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
    };
    CashAccount381 {
        id,
        tp: None,
        ccy: None,
        nm: None,
        prxy: None,
    }
}

pub(crate) fn read_cash_account(acct: &CashAccount381) -> Option<String> {
    if let Some(iban) = &acct.id.iban {
        return Some(iban.clone());
    }
    acct.id.othr.as_ref().map(|o| o.id.clone())
}

/// GrpHdr/SttlmInf from field 53 (settlement account + instructing reimbursement agent).
fn sttlm_instruction(field_53: Option<&Field53SenderCorrespondent>) -> SettlementInstruction71 {
    let mut out = SettlementInstruction71 {
        sttlm_mtd: SettlementMethod1Code1::CodeINDA,
        sttlm_acct: None,
        instg_rmbrsmnt_agt: None,
        instg_rmbrsmnt_agt_acct: None,
        instd_rmbrsmnt_agt: None,
        instd_rmbrsmnt_agt_acct: None,
        thrd_rmbrsmnt_agt: None,
        thrd_rmbrsmnt_agt_acct: None,
    };
    if let Some(f53) = field_53 {
        let p = party_from_field53(f53);
        if let Some(acct) = &p.party_id {
            out.sttlm_acct = Some(account_cash(acct));
        }
        if let Some(bic) = &p.bic {
            out.instg_rmbrsmnt_agt = Some(bif61_from_bic(bic));
        }
    }
    out
}

/// Field 53a from GrpHdr/SttlmInf (account + instructing reimbursement agent).
fn sttlm_to_field53(
    sttlm: &SettlementInstruction71,
    mb: &mut MappingBuilder,
) -> Option<Field53SenderCorrespondent> {
    let acct = sttlm.sttlm_acct.as_ref().and_then(read_cash_account);
    let agt = sttlm.instg_rmbrsmnt_agt.as_ref();
    let agt_bic = agt
        .and_then(|a| a.fin_instn_id.bicfi.clone())
        .filter(|b| !b.is_empty());
    let agt_name = agt
        .and_then(|a| a.fin_instn_id.nm.clone())
        .filter(|n| !n.is_empty());

    if let Some(bic) = agt_bic {
        mb.add(
            "map-53",
            "53A",
            "Sender's Correspondent",
            &acct.clone().unwrap_or_default(),
            "GrpHdr/SttlmInf/SttlmAcct + InstgRmbrsmntAgt",
            "SttlmAcct",
            &acct.clone().unwrap_or_default(),
            "mapped",
        );
        // Field53A stores its party identifier with a leading slash (library convention)
        return Some(Field53SenderCorrespondent::A(Field53A {
            party_identifier: acct.map(|a| format!("/{a}")),
            bic,
        }));
    }
    if let Some(name) = agt_name {
        let mut lines = vec![name];
        if let Some(adr) = agt.and_then(|a| a.fin_instn_id.pstl_adr.as_ref())
            && let Some(adr_lines) = &adr.adr_line
        {
            lines.extend(adr_lines.clone());
        }
        mb.add(
            "map-53",
            "53D",
            "Sender's Correspondent",
            &lines.join(" / "),
            "GrpHdr/SttlmInf/InstgRmbrsmntAgt/FinInstnId",
            "InstgRmbrsmntAgt",
            &lines.join(" / "),
            "mapped",
        );
        return Some(Field53SenderCorrespondent::D(Field53D {
            party_identifier: acct,
            name_and_address: lines,
        }));
    }
    if let Some(account) = acct {
        mb.add(
            "map-53",
            "53B",
            "Sender's Correspondent",
            &account,
            "GrpHdr/SttlmInf/SttlmAcct/Id",
            "SttlmAcct",
            &account,
            "mapped",
        );
        return Some(Field53SenderCorrespondent::B(Field53B {
            party_identifier: Some(account),
            location: None,
        }));
    }
    None
}

fn rmbrsmnt_to_field54(
    agt: Option<&BranchAndFinancialInstitutionIdentification61>,
    mb: &mut MappingBuilder,
) -> Option<Field54ReceiverCorrespondent> {
    let agt = agt?;
    if let Some(bic) = agt.fin_instn_id.bicfi.clone().filter(|b| !b.is_empty()) {
        mb.add(
            "map-54",
            "54A",
            "Receiver's Correspondent",
            &bic,
            "GrpHdr/SttlmInf/InstdRmbrsmntAgt/FinInstnId/BICFI",
            "InstdRmbrsmntAgt",
            &bic,
            "mapped",
        );
        return Some(Field54ReceiverCorrespondent::A(Field54A {
            party_identifier: None,
            bic,
        }));
    }
    let name = agt.fin_instn_id.nm.clone()?;
    let mut lines = vec![name];
    if let Some(adr) = &agt.fin_instn_id.pstl_adr
        && let Some(adr_lines) = &adr.adr_line
    {
        lines.extend(adr_lines.clone());
    }
    mb.add(
        "map-54",
        "54D",
        "Receiver's Correspondent",
        &lines.join(" / "),
        "GrpHdr/SttlmInf/InstdRmbrsmntAgt/FinInstnId",
        "InstdRmbrsmntAgt",
        &lines.join(" / "),
        "mapped",
    );
    Some(Field54ReceiverCorrespondent::D(Field54D {
        party_identifier: None,
        name_and_address: lines,
    }))
}

fn agent_to_field56(
    agt: &BranchAndFinancialInstitutionIdentification61,
) -> Option<Field56Intermediary> {
    let fin = &agt.fin_instn_id;
    if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
        return Some(Field56Intermediary::A(Field56A {
            party_identifier: None,
            bic,
        }));
    }
    if let Some(clr) = &fin.clr_sys_mmb_id {
        return Some(Field56Intermediary::C(Field56C {
            party_identifier: clr.mmb_id.clone(),
        }));
    }
    let name = fin.nm.clone()?;
    let mut lines = vec![name];
    if let Some(adr) = &fin.pstl_adr
        && let Some(adr_lines) = &adr.adr_line
    {
        lines.extend(adr_lines.clone());
    }
    Some(Field56Intermediary::D(Field56D {
        party_identifier: None,
        name_and_address: lines,
    }))
}

fn tag_of_56(f: &Field56Intermediary) -> &'static str {
    match f {
        Field56Intermediary::A(_) => "56A",
        Field56Intermediary::C(_) => "56C",
        Field56Intermediary::D(_) => "56D",
    }
}

fn field56_display(f: &Field56Intermediary) -> String {
    match f {
        Field56Intermediary::A(a) => a.bic.clone(),
        Field56Intermediary::C(c) => c.party_identifier.clone(),
        Field56Intermediary::D(d) => d.name_and_address.join(" / "),
    }
}

pub(crate) fn derive_parties(
    input: &MxDocumentInput,
    instg_bic: Option<&str>,
    instd_bic: Option<&str>,
    mb: &mut MappingBuilder,
) -> (String, String) {
    let (app_sender, app_receiver) = match &input.app_hdr {
        Some(hdr) => (hdr.sender.clone(), hdr.receiver.clone()),
        None => (None, None),
    };
    let sender = app_sender
        .or_else(|| instg_bic.map(str::to_string))
        .unwrap_or_else(|| {
            mb.warn(format!(
                "No AppHdr or InstgAgt BIC present; sender defaulted to {DEFAULT_SENDER_BIC}"
            ));
            DEFAULT_SENDER_BIC.to_string()
        });
    let receiver = app_receiver
        .or_else(|| instd_bic.map(str::to_string))
        .unwrap_or_else(|| {
            mb.warn(format!(
                "No AppHdr or InstdAgt BIC present; receiver defaulted to {DEFAULT_RECEIVER_BIC}"
            ));
            DEFAULT_RECEIVER_BIC.to_string()
        });
    (sender, receiver)
}

pub(crate) fn build_swift_message(
    fields: MT103,
    message_type: &str,
    sender: &str,
    receiver: &str,
    uetr: Option<String>,
) -> SwiftMessage<MT103> {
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
        user_header: uetr.map(|u| UserHeader {
            unique_end_to_end_reference: Some(u),
            ..Default::default()
        }),
        trailer: None,
        message_type: message_type.to_string(),
        fields,
    }
}

// Display helpers ------------------------------------------------------------

fn party_display(p: &crate::mx::PartyInfo) -> String {
    let mut parts = Vec::new();
    if let Some(id) = &p.party_id {
        parts.push(format!("/{id}"));
    }
    if let Some(bic) = &p.bic {
        parts.push(bic.clone());
    }
    if let Some(name) = &p.name {
        parts.push(name.clone());
    }
    parts.extend(p.addr_lines.clone());
    if let Some(loc) = &p.location {
        parts.push(loc.clone());
    }
    if parts.is_empty() {
        "-".to_string()
    } else {
        parts.join(" / ")
    }
}

fn mt_tag_50(f: &Field50OrderingCustomerAFK) -> &'static str {
    match f {
        Field50OrderingCustomerAFK::A(_) => "50A",
        Field50OrderingCustomerAFK::F(_) => "50F",
        Field50OrderingCustomerAFK::K(_) => "50K",
    }
}

fn mt_tag_52(f: &Field52OrderingInstitution) -> &'static str {
    match f {
        Field52OrderingInstitution::A(_) => "52A",
        Field52OrderingInstitution::D(_) => "52D",
    }
}

fn mt_tag_53(f: &Field53SenderCorrespondent) -> &'static str {
    match f {
        Field53SenderCorrespondent::A(_) => "53A",
        Field53SenderCorrespondent::B(_) => "53B",
        Field53SenderCorrespondent::D(_) => "53D",
    }
}

fn mt_tag_54(f: &Field54ReceiverCorrespondent) -> &'static str {
    match f {
        Field54ReceiverCorrespondent::A(_) => "54A",
        Field54ReceiverCorrespondent::B(_) => "54B",
        Field54ReceiverCorrespondent::D(_) => "54D",
    }
}

fn mt_tag_55(f: &swift_mt_message::fields::Field55ThirdReimbursementInstitution) -> &'static str {
    match f {
        swift_mt_message::fields::Field55ThirdReimbursementInstitution::A(_) => "55A",
        swift_mt_message::fields::Field55ThirdReimbursementInstitution::B(_) => "55B",
        swift_mt_message::fields::Field55ThirdReimbursementInstitution::D(_) => "55D",
    }
}

fn mt_tag_56(f: &Field56Intermediary) -> &'static str {
    match f {
        Field56Intermediary::A(_) => "56A",
        Field56Intermediary::C(_) => "56C",
        Field56Intermediary::D(_) => "56D",
    }
}

fn mt_tag_57(f: &Field57AccountWithInstitution) -> &'static str {
    match f {
        Field57AccountWithInstitution::A(_) => "57A",
        Field57AccountWithInstitution::B(_) => "57B",
        Field57AccountWithInstitution::C(_) => "57C",
        Field57AccountWithInstitution::D(_) => "57D",
    }
}

fn mt_tag_59(f: &Field59) -> &'static str {
    match f {
        Field59::A(_) => "59A",
        Field59::F(_) => "59F",
        Field59::NoOption(_) => "59",
    }
}
