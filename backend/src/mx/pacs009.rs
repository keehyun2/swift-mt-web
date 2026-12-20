//! MT202 / MT202 COV <-> pacs.009.001.08 (FinancialInstitutionCreditTransferV08)
//! conversion. The COV variant uses the strongly-typed
//! `pacs_009_001_08_cov::FinancialInstitutionCreditTransferV08` model which
//! carries the `UndrlygCstmrCdtTrf` (Sequence B) block.

use mx_message::document::pacs_009_001_08::{
    AccountIdentification4Choice1, BranchAndFinancialInstitutionIdentification61,
    BranchAndFinancialInstitutionIdentification62, CBPRAmount, CashAccount381,
    CreditTransferTransaction361, FinancialInstitutionCreditTransferV08,
    FinancialInstitutionIdentification181, GenericAccountIdentification11, GroupHeader931,
    InstructionForNextAgent11, PaymentIdentification71, PostalAddress241, RemittanceInformation21,
    SettlementInstruction71, SettlementMethod1Code1,
};
use mx_message::document::pacs_009_001_08_cov as cov;
use quick_xml::de::from_str as xml_from_str;
use swift_mt_message::fields::{
    Field20, Field21NoOption, Field32A, Field33B, Field50A, Field50K, Field50OrderingCustomerAFK,
    Field52A, Field52D, Field52OrderingInstitution, Field53B, Field53SenderCorrespondent,
    Field54ReceiverCorrespondent, Field56A, Field56C, Field56D, Field56Intermediary, Field57A,
    Field57AccountWithInstitution, Field57C, Field57D, Field58, Field58A, Field58D, Field59,
    Field59A, Field59NoOption, Field70, Field72,
};
use swift_mt_message::{MT202, SwiftMessage, headers::*, messages::mt202::MT202SequenceB};

use crate::dto::{ApiError, MxFieldMapping};
use crate::mx::{
    BIZ_SVC_CORE, BIZ_SVC_COV, DEFAULT_RECEIVER_BIC, DEFAULT_SENDER_BIC, MappingBuilder, MxContext,
    MxDocumentInput, MxParseOutcome, build_envelope, date_to_mx, deterministic_uetr,
    format_mt_amount, format_mx_amount, header_parties, looks_like_iban, mx_datetime,
    mx_validation_warnings, pad_bic_12, parse_mx_date, party_from_field50, party_from_field52,
    party_from_field53, party_from_field54, party_from_field56, party_from_field57,
    party_from_field58, party_from_field59, party_lines, serialize_app_hdr, serialize_document,
    uetr_of, wrap_mt_lines,
};

// ---------------------------------------------------------------------------
// MT202 / MT202 COV -> pacs.009.001.08
// ---------------------------------------------------------------------------

pub fn mt202_to_pacs009(msg: &SwiftMessage<MT202>) -> (String, Vec<MxFieldMapping>, Vec<String>) {
    let mut mb = MappingBuilder::default();
    let f = &msg.fields;
    let (sender, receiver) = header_parties(msg);
    let value_date = date_to_mx(f.field_32a.value_date);
    let is_cov = f.sequence_b.is_some()
        || msg
            .user_header
            .as_ref()
            .and_then(|u| u.validation_flag.as_deref())
            == Some("COV");
    let ctx = MxContext {
        sender: sender.clone(),
        receiver: receiver.clone(),
        msg_id: f.field_20.reference.clone(),
        cre_dt: mx_datetime(&value_date),
        msg_def: "pacs.009.001.08".to_string(),
        biz_svc: if is_cov {
            BIZ_SVC_COV.to_string()
        } else {
            BIZ_SVC_CORE.to_string()
        },
    };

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
            mb.warn("Block 3 UETR (:121:) missing — deterministic placeholder UETR generated for pacs.009 PmtId/UETR");
            u
        }
    };
    if let Some(flag) = msg
        .user_header
        .as_ref()
        .and_then(|u| u.validation_flag.as_ref())
        && flag != "COV"
    {
        mb.add_lossy_unmapped("map-block3-119", "Block3:119", "Validation Flag", flag);
    }

    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &f.field_20.reference,
        "GrpHdr/MsgId + AppHdr/BizMsgIdr + CdtTrfTxInf/PmtId/InstrId",
        "MsgId",
        &f.field_20.reference,
        "mapped",
    );
    mb.add(
        "map-21",
        "21",
        "Related Reference",
        &f.field_21.reference,
        "CdtTrfTxInf/PmtId/EndToEndId",
        "EndToEndId",
        &f.field_21.reference,
        "mapped",
    );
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

    // :52: -> Dbtr (financial institution)
    let mut dbtr_bic: Option<String> = None;
    if let Some(ref f52) = f.field_52 {
        let p = party_from_field52(f52);
        dbtr_bic = p.bic.clone();
        mb.add(
            "map-52",
            mt_tag_52(f52),
            "Ordering Institution",
            &party_display(&p),
            "CdtTrfTxInf/Dbtr/FinInstnId",
            "Dbtr",
            &party_display(&p),
            "mapped",
        );
    }
    let dbtr_final = dbtr_bic.unwrap_or_else(|| {
        mb.add_note(
            "map-52-fallback",
            "52",
            "Ordering Institution",
            "",
            "CdtTrfTxInf/Dbtr/FinInstnId/BICFI",
            "BICFI",
            &ctx.sender,
            "derived",
            Some("Field 52a absent; sender BIC used as debtor FI"),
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

    // :54: lossy — CBPR+ pacs.009 SttlmInf carries no reimbursement agents
    if let Some(ref f54) = f.field_54 {
        let p = party_from_field54(f54);
        mb.add_note(
            "map-54",
            mt_tag_54(f54),
            "Receiver's Correspondent",
            &party_display(&p),
            "GrpHdr/SttlmInf",
            "SttlmInf",
            "",
            "lossy",
            Some("CBPR+ pacs.009 SttlmInf has no InstdRmbrsmntAgt element"),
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
    if let Some(ref f57) = f.field_57 {
        let p = party_from_field57(f57);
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

    // :58: -> Cdtr
    let party58 = party_from_field58(&f.field_58);
    mb.add(
        "map-58",
        mt_tag_58(&f.field_58),
        "Beneficiary Institution",
        &party_display(&party58),
        "CdtTrfTxInf/Cdtr/FinInstnId",
        "Cdtr",
        &party_display(&party58),
        "mapped",
    );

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

    // 13C lossy
    if let Some(ref f13c) = f.field_13c {
        mb.add_lossy_unmapped("map-13c", "13C", "Time Indication", &f13c.len().to_string());
    }

    // Sequence B (COV) mappings
    let mut undrlyg: Option<cov::CreditTransferTransaction371> = None;
    if let Some(ref seq_b) = f.sequence_b {
        let u50 = seq_b.ordering_customer.as_ref().map(party_from_field50);
        let u52 = seq_b.ordering_institution.as_ref().map(party_from_field52);
        let u56 = seq_b.intermediary.as_ref().map(party_from_field56);
        let u57 = seq_b
            .account_with_institution
            .as_ref()
            .map(party_from_field57);
        let u59 = seq_b.beneficiary_customer.as_ref().map(party_from_field59);
        let u70 = seq_b.remittance_information.as_ref();
        let u72 = seq_b.sender_to_receiver_information.as_ref();
        let u33b = seq_b.currency_amount.as_ref();

        if let Some(p) = &u50 {
            mb.add(
                "map-seqb-50",
                mt_tag_50(seq_b.ordering_customer.as_ref().unwrap()),
                "Underlying Ordering Customer",
                &party_display(p),
                "UndrlygCstmrCdtTrf/Dbtr + DbtrAcct",
                "Dbtr",
                &party_display(p),
                "mapped",
            );
        }
        if let Some(p) = &u52 {
            mb.add(
                "map-seqb-52",
                mt_tag_52(seq_b.ordering_institution.as_ref().unwrap()),
                "Underlying Ordering Institution",
                &party_display(p),
                "UndrlygCstmrCdtTrf/DbtrAgt/FinInstnId",
                "DbtrAgt",
                &party_display(p),
                "mapped",
            );
        }
        if let Some(p) = &u56 {
            mb.add(
                "map-seqb-56",
                mt_tag_56(seq_b.intermediary.as_ref().unwrap()),
                "Underlying Intermediary",
                &party_display(p),
                "UndrlygCstmrCdtTrf/IntrmyAgt1",
                "IntrmyAgt1",
                &party_display(p),
                "mapped",
            );
        }
        if let Some(p) = &u57 {
            mb.add(
                "map-seqb-57",
                mt_tag_57(seq_b.account_with_institution.as_ref().unwrap()),
                "Underlying Account With Institution",
                &party_display(p),
                "UndrlygCstmrCdtTrf/CdtrAgt",
                "CdtrAgt",
                &party_display(p),
                "mapped",
            );
        }
        if let Some(p) = &u59 {
            mb.add(
                "map-seqb-59",
                mt_tag_59(seq_b.beneficiary_customer.as_ref().unwrap()),
                "Underlying Beneficiary Customer",
                &party_display(p),
                "UndrlygCstmrCdtTrf/Cdtr + CdtrAcct",
                "Cdtr",
                &party_display(p),
                "mapped",
            );
        }
        if let Some(f70) = u70 {
            let joined = f70.narrative.join(" ");
            let (lines, truncated) = wrap_mt_lines(&joined, 140, 1);
            if truncated {
                mb.warn("Sequence B field 70 truncated to 140 characters for UndrlygCstmrCdtTrf/RmtInf/Ustrd");
            }
            mb.add(
                "map-seqb-70",
                "70",
                "Underlying Remittance Information",
                &f70.narrative.join(" / "),
                "UndrlygCstmrCdtTrf/RmtInf/Ustrd",
                "Ustrd",
                &lines.first().cloned().unwrap_or_default(),
                "mapped",
            );
        }
        if let Some(f72) = u72 {
            let joined = f72.information.join(" ");
            let clipped: String = joined.chars().take(140).collect();
            mb.add(
                "map-seqb-72",
                "72",
                "Underlying Sender to Receiver Info",
                &f72.information.join(" / "),
                "UndrlygCstmrCdtTrf/InstrForNxtAgt/InstrInf",
                "InstrInf",
                &clipped,
                "mapped",
            );
        }
        if let Some(f33b) = u33b {
            mb.add(
                "map-seqb-33b",
                "33B",
                "Underlying Currency/Instructed Amount",
                &format!(
                    "{} {}",
                    f33b.currency,
                    format_mt_amount(f33b.amount, &f33b.currency)
                ),
                "UndrlygCstmrCdtTrf/InstdAmt[@Ccy]",
                "InstdAmt",
                &format!(
                    "{} {}",
                    f33b.currency,
                    format_mx_amount(f33b.amount, &f33b.currency)
                ),
                "mapped",
            );
        }

        let u_dbtr = u50.unwrap_or_default();
        let u59_party = u59.unwrap_or_default();
        undrlyg = Some(cov::CreditTransferTransaction371 {
            ultmt_dbtr: None,
            initg_pty: None,
            dbtr: cov_party_to_party1352(&u_dbtr),
            dbtr_acct: u_dbtr.party_id.as_ref().map(|acct| cov_account_cash(acct)),
            dbtr_agt: match &u52.and_then(|p| p.bic) {
                Some(bic) => cov_bif61_from_bic(bic),
                None => cov_bif61_from_bic(&ctx.sender),
            },
            dbtr_agt_acct: None,
            prvs_instg_agt1: None,
            prvs_instg_agt1_acct: None,
            prvs_instg_agt2: None,
            prvs_instg_agt2_acct: None,
            prvs_instg_agt3: None,
            prvs_instg_agt3_acct: None,
            intrmy_agt1: u56.as_ref().map(cov_bif61_from_party),
            intrmy_agt1_acct: None,
            intrmy_agt2: None,
            intrmy_agt2_acct: None,
            intrmy_agt3: None,
            intrmy_agt3_acct: None,
            cdtr_agt: cov::BranchAndFinancialInstitutionIdentification63 {
                fin_instn_id: cov::FinancialInstitutionIdentification181 {
                    bicfi: Some(
                        u57.and_then(|p| p.bic)
                            .unwrap_or_else(|| ctx.receiver.clone()),
                    ),
                    ..Default::default()
                },
                brnch_id: None,
            },
            cdtr_agt_acct: None,
            cdtr: cov_party_to_party1353(&u59_party),
            cdtr_acct: u59_party
                .party_id
                .as_ref()
                .map(|acct| cov_account_cash(acct)),
            ultmt_cdtr: None,
            instr_for_cdtr_agt: None,
            instr_for_nxt_agt: u72.map(|f72| {
                let joined: String = f72.information.join(" ").chars().take(140).collect();
                vec![cov::InstructionForNextAgent11 {
                    instr_inf: Some(joined),
                }]
            }),
            rmt_inf: u70.map(|f70| {
                let joined = f70.narrative.join(" ");
                let (lines, _) = wrap_mt_lines(&joined, 140, 1);
                cov::RemittanceInformation161 {
                    ustrd: Some(lines.first().cloned().unwrap_or_default()),
                    strd: None,
                }
            }),
            instd_amt: u33b.map(|f33b| cov::CBPRAmount1 {
                ccy: f33b.currency.clone(),
                value: f33b.amount,
            }),
        });
    } else if is_cov {
        mb.warn("validation_flag COV is set but no Sequence B (underlying customer) fields are present; converting as core pacs.009");
    }

    // ------------------------------------------------------------------
    // Build the typed pacs.009 model (core or COV)
    // ------------------------------------------------------------------
    let pmt_id = PaymentIdentification71 {
        instr_id: f.field_20.reference.clone(),
        end_to_end_id: f.field_21.reference.clone(),
        tx_id: None,
        uetr: uetr.clone(),
        clr_sys_ref: None,
    };
    let intr_bk_amt = CBPRAmount {
        ccy: f.field_32a.currency.clone(),
        value: f.field_32a.amount,
    };
    let sttlm_inf = sttlm_instruction(f.field_53.as_ref());
    let grp_hdr = GroupHeader931 {
        msg_id: ctx.msg_id.clone(),
        cre_dt_tm: ctx.cre_dt.clone(),
        nb_of_txs: Default::default(),
        sttlm_inf,
    };
    let cdtr = bif61_from_party(&party58);
    let dbtr = bif61_from_bic(&dbtr_final);
    let intrmy_party = f.field_56.as_ref().map(party_from_field56);
    let cdtr_agt_party = f.field_57.as_ref().map(party_from_field57);
    let rmt_inf: Option<RemittanceInformation21> = None;

    let (doc_xml, app_hdr);
    if let Some(undrlyg) = undrlyg {
        let doc = cov::FinancialInstitutionCreditTransferV08 {
            grp_hdr: cov::GroupHeader931 {
                msg_id: ctx.msg_id.clone(),
                cre_dt_tm: ctx.cre_dt.clone(),
                nb_of_txs: Default::default(),
                sttlm_inf: cov_sttlm_instruction(f.field_53.as_ref()),
            },
            cdt_trf_tx_inf: cov::CreditTransferTransaction361 {
                pmt_id: cov::PaymentIdentification71 {
                    instr_id: pmt_id.instr_id.clone(),
                    end_to_end_id: pmt_id.end_to_end_id.clone(),
                    tx_id: None,
                    uetr: uetr.clone(),
                    clr_sys_ref: None,
                },
                pmt_tp_inf: None,
                intr_bk_sttlm_amt: cov::CBPRAmount1 {
                    ccy: intr_bk_amt.ccy.clone(),
                    value: intr_bk_amt.value,
                },
                intr_bk_sttlm_dt: value_date.clone(),
                sttlm_prty: None,
                sttlm_tm_indctn: None,
                sttlm_tm_req: None,
                prvs_instg_agt1: None,
                prvs_instg_agt1_acct: None,
                prvs_instg_agt2: None,
                prvs_instg_agt2_acct: None,
                prvs_instg_agt3: None,
                prvs_instg_agt3_acct: None,
                instg_agt: cov_bif62_from_bic(&ctx.sender),
                instd_agt: cov_bif62_from_bic(&ctx.receiver),
                intrmy_agt1: intrmy_party.as_ref().map(cov_bif61_from_party),
                intrmy_agt1_acct: None,
                intrmy_agt2: None,
                intrmy_agt2_acct: None,
                intrmy_agt3: None,
                intrmy_agt3_acct: None,
                dbtr: cov_bif61_from_bic(&dbtr_final),
                dbtr_acct: None,
                dbtr_agt: None,
                dbtr_agt_acct: None,
                cdtr_agt: cdtr_agt_party.as_ref().map(cov_bif61_from_party),
                cdtr_agt_acct: None,
                cdtr: cov_bif61_from_party(&party58),
                cdtr_acct: None,
                instr_for_cdtr_agt: None,
                instr_for_nxt_agt: instr_inf.as_ref().map(|entries| {
                    entries
                        .iter()
                        .map(|e| cov::InstructionForNextAgent11 {
                            instr_inf: e.instr_inf.clone(),
                        })
                        .collect()
                }),
                purp: None,
                rmt_inf: None,
                undrlyg_cstmr_cdt_trf: undrlyg,
            },
        };
        app_hdr = ctx.build_app_hdr();
        let mut warnings = mb.warnings.clone();
        warnings.extend(mx_validation_warnings(&doc, "Document"));
        warnings.extend(mx_validation_warnings(&app_hdr, "AppHdr"));
        mb.warnings = warnings;
        let xml = serialize_document(&doc, "FinancialInstitutionCreditTransferV08", "FICdtTrf")
            .expect("document serialization cannot fail after rename");
        let hdr_xml = serialize_app_hdr(&app_hdr).expect("AppHdr serialization cannot fail");
        doc_xml = (xml, hdr_xml);
    } else {
        let doc = FinancialInstitutionCreditTransferV08 {
            grp_hdr,
            cdt_trf_tx_inf: CreditTransferTransaction361 {
                pmt_id,
                pmt_tp_inf: None,
                intr_bk_sttlm_amt: intr_bk_amt,
                intr_bk_sttlm_dt: value_date.clone(),
                sttlm_prty: None,
                sttlm_tm_indctn: None,
                sttlm_tm_req: None,
                prvs_instg_agt1: None,
                prvs_instg_agt1_acct: None,
                prvs_instg_agt2: None,
                prvs_instg_agt2_acct: None,
                prvs_instg_agt3: None,
                prvs_instg_agt3_acct: None,
                instg_agt: bif62_from_bic(&ctx.sender),
                instd_agt: bif62_from_bic(&ctx.receiver),
                intrmy_agt1: intrmy_party.as_ref().map(bif61_from_party),
                intrmy_agt1_acct: None,
                intrmy_agt2: None,
                intrmy_agt2_acct: None,
                intrmy_agt3: None,
                intrmy_agt3_acct: None,
                dbtr,
                dbtr_acct: None,
                dbtr_agt: None,
                dbtr_agt_acct: None,
                cdtr_agt: cdtr_agt_party.as_ref().map(bif61_from_party),
                cdtr_agt_acct: None,
                cdtr,
                cdtr_acct: None,
                instr_for_cdtr_agt: None,
                instr_for_nxt_agt: instr_inf,
                purp: None,
                rmt_inf,
            },
        };
        app_hdr = ctx.build_app_hdr();
        let mut warnings = mb.warnings.clone();
        warnings.extend(mx_validation_warnings(&doc, "Document"));
        warnings.extend(mx_validation_warnings(&app_hdr, "AppHdr"));
        mb.warnings = warnings;
        let xml = serialize_document(&doc, "FinancialInstitutionCreditTransferV08", "FICdtTrf")
            .expect("document serialization cannot fail after rename");
        let hdr_xml = serialize_app_hdr(&app_hdr).expect("AppHdr serialization cannot fail");
        doc_xml = (xml, hdr_xml);
    }

    let xml = build_envelope(&doc_xml.1, &doc_xml.0, &ctx.document_namespace())
        .expect("envelope XML is well-formed");
    (xml, mb.mappings, mb.warnings)
}

// ---------------------------------------------------------------------------
// pacs.009.001.08 -> MT202 / MT202 COV
// ---------------------------------------------------------------------------

pub fn pacs009_to_mt202(input: &MxDocumentInput) -> Result<MxParseOutcome, ApiError> {
    let mut mb = MappingBuilder::default();

    // Extract common values from either variant first (via serde_json-free
    // targeted deserialization of the two typed models).
    let (sender, receiver, reference, related_ref, value_date, amount_ccy, amount_val, uetr);

    let cov_doc: Option<cov::FinancialInstitutionCreditTransferV08>;

    if input.is_cov {
        let doc: cov::FinancialInstitutionCreditTransferV08 = xml_from_str(&input.inner_xml)
            .map_err(|e| ApiError::parse_error(format!("Invalid pacs.009 COV Document: {e}")))?;
        cov_doc = Some(doc);
        let tx = &cov_doc.as_ref().unwrap().cdt_trf_tx_inf;
        let grp = &cov_doc.as_ref().unwrap().grp_hdr;
        sender = derive_parties_cov(
            input,
            Some(tx.instg_agt.fin_instn_id.bicfi.as_str()),
            Some(tx.instd_agt.fin_instn_id.bicfi.as_str()),
            &mut mb,
        );
        receiver = sender.1;
        let sender = sender.0;
        reference = if !grp.msg_id.is_empty() {
            grp.msg_id.clone()
        } else {
            tx.pmt_id.instr_id.clone()
        };
        related_ref = if tx.pmt_id.end_to_end_id.is_empty() {
            mb.warn("PmtId/EndToEndId missing; field 21 defaulted to the transaction reference");
            reference.clone()
        } else {
            tx.pmt_id.end_to_end_id.clone()
        };
        value_date = parse_mx_date(&tx.intr_bk_sttlm_dt)
            .map_err(|e| ApiError::parse_error(format!("Invalid IntrBkSttlmDt: {e}")))?;
        amount_ccy = tx.intr_bk_sttlm_amt.ccy.clone();
        amount_val = tx.intr_bk_sttlm_amt.value;
        uetr = tx.pmt_id.uetr.clone();
        return build_mt202_from_cov(
            cov_doc.as_ref().unwrap(),
            sender,
            receiver,
            reference,
            related_ref,
            value_date,
            amount_ccy,
            amount_val,
            uetr,
            &mut mb,
        );
    }

    let core_doc: FinancialInstitutionCreditTransferV08 = xml_from_str(&input.inner_xml)
        .map_err(|e| ApiError::parse_error(format!("Invalid pacs.009 Document: {e}")))?;
    let tx = &core_doc.cdt_trf_tx_inf;
    let grp = &core_doc.grp_hdr;
    let (sender, receiver) = derive_parties(
        input,
        Some(tx.instg_agt.fin_instn_id.bicfi.as_str()),
        Some(tx.instd_agt.fin_instn_id.bicfi.as_str()),
        &mut mb,
    );
    reference = if !grp.msg_id.is_empty() {
        grp.msg_id.clone()
    } else {
        tx.pmt_id.instr_id.clone()
    };
    related_ref = if tx.pmt_id.end_to_end_id.is_empty() {
        mb.warn("PmtId/EndToEndId missing; field 21 defaulted to the transaction reference");
        reference.clone()
    } else {
        tx.pmt_id.end_to_end_id.clone()
    };
    value_date = parse_mx_date(&tx.intr_bk_sttlm_dt)
        .map_err(|e| ApiError::parse_error(format!("Invalid IntrBkSttlmDt: {e}")))?;
    amount_ccy = tx.intr_bk_sttlm_amt.ccy.clone();
    amount_val = tx.intr_bk_sttlm_amt.value;
    uetr = tx.pmt_id.uetr.clone();

    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &reference,
        "GrpHdr/MsgId + CdtTrfTxInf/PmtId/InstrId",
        "MsgId",
        &grp.msg_id,
        "mapped",
    );
    mb.add(
        "map-21",
        "21",
        "Related Reference",
        &related_ref,
        "CdtTrfTxInf/PmtId/EndToEndId",
        "EndToEndId",
        &tx.pmt_id.end_to_end_id,
        "mapped",
    );
    mb.add(
        "map-32a",
        "32A",
        "Value Date/Currency/Amount",
        &format!(
            "{} {} {}",
            date_to_mx(value_date),
            amount_ccy,
            format_mt_amount(amount_val, &amount_ccy)
        ),
        "CdtTrfTxInf/IntrBkSttlmAmt + IntrBkSttlmDt",
        "IntrBkSttlmAmt",
        &format!(
            "{} {}",
            amount_ccy,
            format_mx_amount(amount_val, &amount_ccy)
        ),
        "mapped",
    );

    if !uetr.is_empty() {
        mb.add(
            "map-block3-121",
            "Block3:121",
            "UETR",
            &uetr,
            "CdtTrfTxInf/PmtId/UETR",
            "UETR",
            &uetr,
            "mapped",
        );
    }

    // :52: (Dbtr)
    let field_52 = {
        let fin = &tx.dbtr.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-52",
                "52A",
                "Ordering Institution",
                &bic,
                "CdtTrfTxInf/Dbtr/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            Some(Field52OrderingInstitution::A(Field52A {
                party_identifier: None,
                bic,
            }))
        } else {
            fin.nm.clone().filter(|n| !n.is_empty()).map(|name| {
                let mut lines = vec![name];
                if let Some(adr) = &fin.pstl_adr
                    && let Some(adr_lines) = &adr.adr_line
                {
                    lines.extend(adr_lines.clone());
                }
                mb.add(
                    "map-52",
                    "52D",
                    "Ordering Institution",
                    &lines.join(" / "),
                    "CdtTrfTxInf/Dbtr/FinInstnId/Nm",
                    "Nm",
                    &lines.join(" / "),
                    "mapped",
                );
                Field52OrderingInstitution::D(Field52D {
                    party_identifier: None,
                    name_and_address: lines,
                })
            })
        }
    };

    // :53:
    let field_53 = sttlm_to_field53(&grp.sttlm_inf, &mut mb);
    // :54: CBPR+ pacs.009 SttlmInf carries no reimbursement agents -> lossy
    let field_54: Option<Field54ReceiverCorrespondent> = None;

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

    // :57:
    let field_57: Option<Field57AccountWithInstitution> = tx.cdtr_agt.as_ref().and_then(|agt| {
        let fin = &agt.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-57",
                "57A",
                "Account With Institution",
                &bic,
                "CdtTrfTxInf/CdtrAgt/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            return Some(Field57AccountWithInstitution::A(Field57A {
                party_identifier: None,
                bic,
            }));
        }
        if let Some(clr) = &fin.clr_sys_mmb_id {
            mb.add(
                "map-57",
                "57C",
                "Account With Institution",
                &clr.mmb_id,
                "CdtTrfTxInf/CdtrAgt/FinInstnId/ClrSysMmbId/MmbId",
                "MmbId",
                &clr.mmb_id,
                "mapped",
            );
            return Some(Field57AccountWithInstitution::C(Field57C {
                party_identifier: clr.mmb_id.clone(),
            }));
        }
        let name = fin.nm.clone().filter(|n| !n.is_empty())?;
        let mut lines = vec![name];
        if let Some(adr) = &fin.pstl_adr
            && let Some(adr_lines) = &adr.adr_line
        {
            lines.extend(adr_lines.clone());
        }
        mb.add(
            "map-57",
            "57D",
            "Account With Institution",
            &lines.join(" / "),
            "CdtTrfTxInf/CdtrAgt/FinInstnId/Nm",
            "Nm",
            &lines.join(" / "),
            "mapped",
        );
        Some(Field57AccountWithInstitution::D(Field57D {
            party_identifier: None,
            name_and_address: lines,
        }))
    });

    // :58: (Cdtr)
    let field_58 = {
        let fin = &tx.cdtr.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-58",
                "58A",
                "Beneficiary Institution",
                &bic,
                "CdtTrfTxInf/Cdtr/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            Field58::A(Field58A {
                party_identifier: None,
                bic,
            })
        } else {
            let name = fin.nm.clone().unwrap_or_else(|| "UNKNOWN".to_string());
            let mut lines = vec![name];
            if let Some(adr) = &fin.pstl_adr
                && let Some(adr_lines) = &adr.adr_line
            {
                lines.extend(adr_lines.clone());
            }
            mb.add(
                "map-58",
                "58D",
                "Beneficiary Institution",
                &lines.join(" / "),
                "CdtTrfTxInf/Cdtr/FinInstnId/Nm",
                "Nm",
                &lines.join(" / "),
                "mapped",
            );
            Field58::D(Field58D {
                party_identifier: None,
                name_and_address: lines,
            })
        }
    };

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

    let msg = MT202 {
        field_20: Field20 {
            reference: reference.clone(),
        },
        field_21: Field21NoOption {
            reference: related_ref,
        },
        field_13c: None,
        field_32a: Field32A {
            value_date,
            currency: amount_ccy,
            amount: amount_val,
        },
        field_52,
        field_53,
        field_54,
        field_56,
        field_57,
        field_58,
        field_72,
        sequence_b: None,
    };

    let swift = build_swift_message_mt202(
        msg,
        "202",
        &sender,
        &receiver,
        if uetr.is_empty() { None } else { Some(uetr) },
        None,
    );
    let validation = crate::registry::to_validation_summary(&swift.validate());
    let fin = swift.to_mt_message();
    let data = serde_json::to_value(&swift)
        .map_err(|e| ApiError::internal(format!("Failed to serialize MT202 JSON: {e}")))?;

    Ok(MxParseOutcome {
        mt_code: "MT202".to_string(),
        data,
        fin,
        validation,
        mappings: std::mem::take(&mut mb.mappings),
        warnings: std::mem::take(&mut mb.warnings),
    })
}

/// Build the MT202 (with Sequence B) from a COV pacs.009 document.
#[allow(clippy::too_many_arguments)]
fn build_mt202_from_cov(
    doc: &cov::FinancialInstitutionCreditTransferV08,
    sender: String,
    receiver: String,
    reference: String,
    related_ref: String,
    value_date: chrono::NaiveDate,
    amount_ccy: String,
    amount_val: f64,
    uetr: String,
    mb: &mut MappingBuilder,
) -> Result<MxParseOutcome, ApiError> {
    let tx = &doc.cdt_trf_tx_inf;
    let grp = &doc.grp_hdr;

    mb.add(
        "map-20",
        "20",
        "Transaction Reference",
        &reference,
        "GrpHdr/MsgId + CdtTrfTxInf/PmtId/InstrId",
        "MsgId",
        &grp.msg_id,
        "mapped",
    );
    mb.add(
        "map-21",
        "21",
        "Related Reference",
        &related_ref,
        "CdtTrfTxInf/PmtId/EndToEndId",
        "EndToEndId",
        &tx.pmt_id.end_to_end_id,
        "mapped",
    );
    mb.add(
        "map-32a",
        "32A",
        "Value Date/Currency/Amount",
        &format!(
            "{} {} {}",
            date_to_mx(value_date),
            amount_ccy,
            format_mt_amount(amount_val, &amount_ccy)
        ),
        "CdtTrfTxInf/IntrBkSttlmAmt + IntrBkSttlmDt",
        "IntrBkSttlmAmt",
        &format!(
            "{} {}",
            amount_ccy,
            format_mx_amount(amount_val, &amount_ccy)
        ),
        "mapped",
    );
    if !uetr.is_empty() {
        mb.add(
            "map-block3-121",
            "Block3:121",
            "UETR",
            &uetr,
            "CdtTrfTxInf/PmtId/UETR",
            "UETR",
            &uetr,
            "mapped",
        );
    }
    mb.add_note(
        "map-cov",
        "Block3:119",
        "Validation Flag (COV)",
        "COV",
        "UndrlygCstmrCdtTrf",
        "UndrlygCstmrCdtTrf",
        "present",
        "derived",
        Some("MT202 COV derived from the presence of UndrlygCstmrCdtTrf"),
    );

    // Sequence A fields from the COV transaction
    let field_52 = {
        let fin = &tx.dbtr.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-52",
                "52A",
                "Ordering Institution",
                &bic,
                "CdtTrfTxInf/Dbtr/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            Some(Field52OrderingInstitution::A(Field52A {
                party_identifier: None,
                bic,
            }))
        } else {
            None
        }
    };
    let field_53 = sttlm_to_field53_cov(&grp.sttlm_inf, mb);
    let field_54: Option<Field54ReceiverCorrespondent> = None;
    let field_56: Option<Field56Intermediary> = tx.intrmy_agt1.as_ref().and_then(|agt| {
        let f56 = agent_to_field56_cov(agt);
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
    let field_57: Option<Field57AccountWithInstitution> = tx.cdtr_agt.as_ref().and_then(|agt| {
        let fin = &agt.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-57",
                "57A",
                "Account With Institution",
                &bic,
                "CdtTrfTxInf/CdtrAgt/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            return Some(Field57AccountWithInstitution::A(Field57A {
                party_identifier: None,
                bic,
            }));
        }
        None
    });
    let field_58 = {
        let fin = &tx.cdtr.fin_instn_id;
        if let Some(bic) = fin.bicfi.clone().filter(|b| !b.is_empty()) {
            mb.add(
                "map-58",
                "58A",
                "Beneficiary Institution",
                &bic,
                "CdtTrfTxInf/Cdtr/FinInstnId/BICFI",
                "BICFI",
                &bic,
                "mapped",
            );
            Field58::A(Field58A {
                party_identifier: None,
                bic,
            })
        } else {
            let name = fin.nm.clone().unwrap_or_else(|| "UNKNOWN".to_string());
            let mut lines = vec![name];
            if let Some(adr) = &fin.pstl_adr
                && let Some(adr_lines) = &adr.adr_line
            {
                lines.extend(adr_lines.clone());
            }
            mb.add(
                "map-58",
                "58D",
                "Beneficiary Institution",
                &lines.join(" / "),
                "CdtTrfTxInf/Cdtr/FinInstnId/Nm",
                "Nm",
                &lines.join(" / "),
                "mapped",
            );
            Field58::D(Field58D {
                party_identifier: None,
                name_and_address: lines,
            })
        }
    };
    let field_72 = tx.instr_for_nxt_agt.as_ref().map(|instrs| {
        let joined: String = instrs
            .iter()
            .filter_map(|i| i.instr_inf.clone())
            .collect::<Vec<_>>()
            .join(" ");
        let (lines, _) = wrap_mt_lines(&joined, 35, 6);
        Field72 { information: lines }
    });

    // Sequence B from UndrlygCstmrCdtTrf
    let und = &tx.undrlyg_cstmr_cdt_trf;
    let u_dbtr_name = und.dbtr.nm.clone().filter(|n| !n.trim().is_empty());
    let u_dbtr_addr: Vec<String> = und
        .dbtr
        .pstl_adr
        .as_ref()
        .and_then(|p| p.adr_line.clone())
        .unwrap_or_default();
    let u_dbtr_acct = und.dbtr_acct.as_ref().and_then(read_cash_account_cov);
    let u_dbtr_agt_bic = und
        .dbtr_agt
        .fin_instn_id
        .bicfi
        .clone()
        .filter(|b| !b.is_empty());

    let ordering_customer = if u_dbtr_name.is_none() && u_dbtr_addr.is_empty() {
        match &u_dbtr_agt_bic {
            Some(bic) => {
                mb.add(
                    "map-seqb-50",
                    "50A",
                    "Underlying Ordering Customer",
                    &u_dbtr_acct.clone().unwrap_or_default(),
                    "UndrlygCstmrCdtTrf/DbtrAcct + DbtrAgt",
                    "DbtrAcct",
                    &u_dbtr_acct.clone().unwrap_or_default(),
                    "mapped",
                );
                Field50OrderingCustomerAFK::A(Field50A {
                    party_identifier: u_dbtr_acct,
                    bic: bic.clone(),
                })
            }
            None => Field50OrderingCustomerAFK::K(Field50K {
                account: u_dbtr_acct,
                name_and_address: party_lines(None, u_dbtr_addr.clone()),
            }),
        }
    } else {
        mb.add(
            "map-seqb-50",
            "50K",
            "Underlying Ordering Customer",
            &u_dbtr_name.clone().unwrap_or_default(),
            "UndrlygCstmrCdtTrf/Dbtr (Nm, PstlAdr/AdrLine)",
            "Dbtr",
            &u_dbtr_name.clone().unwrap_or_default(),
            "mapped",
        );
        Field50OrderingCustomerAFK::K(Field50K {
            account: u_dbtr_acct,
            name_and_address: party_lines(u_dbtr_name, u_dbtr_addr),
        })
    };

    let ordering_institution = u_dbtr_agt_bic.as_ref().map(|bic| {
        mb.add(
            "map-seqb-52",
            "52A",
            "Underlying Ordering Institution",
            bic,
            "UndrlygCstmrCdtTrf/DbtrAgt/FinInstnId/BICFI",
            "BICFI",
            bic,
            "mapped",
        );
        Field52OrderingInstitution::A(Field52A {
            party_identifier: None,
            bic: bic.clone(),
        })
    });

    let intermediary = und.intrmy_agt1.as_ref().and_then(|agt| {
        let f56 = agent_to_field56_cov(agt);
        if let Some(ref f) = f56 {
            mb.add(
                "map-seqb-56",
                tag_of_56(f),
                "Underlying Intermediary",
                &field56_display(f),
                "UndrlygCstmrCdtTrf/IntrmyAgt1/FinInstnId",
                "IntrmyAgt1",
                &field56_display(f),
                "mapped",
            );
        }
        f56
    });

    let u_cdtr_agt_bic = und
        .cdtr_agt
        .fin_instn_id
        .bicfi
        .clone()
        .filter(|b| !b.is_empty());
    let account_with_institution = u_cdtr_agt_bic.as_ref().map(|bic| {
        mb.add(
            "map-seqb-57",
            "57A",
            "Underlying Account With Institution",
            bic,
            "UndrlygCstmrCdtTrf/CdtrAgt/FinInstnId/BICFI",
            "BICFI",
            bic,
            "mapped",
        );
        Field57AccountWithInstitution::A(Field57A {
            party_identifier: None,
            bic: bic.clone(),
        })
    });

    let u_cdtr_name = und.cdtr.nm.clone().filter(|n| !n.trim().is_empty());
    let u_cdtr_addr: Vec<String> = und
        .cdtr
        .pstl_adr
        .as_ref()
        .and_then(|p| p.adr_line.clone())
        .unwrap_or_default();
    let u_cdtr_acct = und.cdtr_acct.as_ref().and_then(read_cash_account_cov);
    let beneficiary_customer = if u_cdtr_name.is_none() && u_cdtr_addr.is_empty() {
        match &u_cdtr_agt_bic {
            Some(bic) => {
                mb.add(
                    "map-seqb-59",
                    "59A",
                    "Underlying Beneficiary Customer",
                    &u_cdtr_acct.clone().unwrap_or_default(),
                    "UndrlygCstmrCdtTrf/CdtrAcct + CdtrAgt",
                    "CdtrAcct",
                    &u_cdtr_acct.clone().unwrap_or_default(),
                    "mapped",
                );
                Field59::A(Field59A {
                    account: u_cdtr_acct,
                    bic: bic.clone(),
                })
            }
            None => Field59::NoOption(Field59NoOption {
                account: u_cdtr_acct,
                name_and_address: party_lines(None, u_cdtr_addr.clone()),
            }),
        }
    } else {
        mb.add(
            "map-seqb-59",
            "59",
            "Underlying Beneficiary Customer",
            &u_cdtr_name.clone().unwrap_or_default(),
            "UndrlygCstmrCdtTrf/Cdtr (Nm, PstlAdr/AdrLine)",
            "Cdtr",
            &u_cdtr_name.clone().unwrap_or_default(),
            "mapped",
        );
        Field59::NoOption(Field59NoOption {
            account: u_cdtr_acct,
            name_and_address: party_lines(u_cdtr_name, u_cdtr_addr),
        })
    };

    let remittance_information = und
        .rmt_inf
        .as_ref()
        .and_then(|r| r.ustrd.clone())
        .filter(|u| !u.trim().is_empty())
        .map(|ustrd| {
            let (lines, truncated) = wrap_mt_lines(&ustrd, 35, 4);
            if truncated {
                mb.warn("UndrlygCstmrCdtTrf/RmtInf/Ustrd truncated to 4 lines x 35 characters for field 70");
            }
            mb.add(
                "map-seqb-70",
                "70",
                "Underlying Remittance Information",
                &lines.join(" / "),
                "UndrlygCstmrCdtTrf/RmtInf/Ustrd",
                "Ustrd",
                &ustrd,
                "mapped",
            );
            Field70 { narrative: lines }
        });

    let sender_to_receiver_information = und.instr_for_nxt_agt.as_ref().map(|instrs| {
        let lines: Vec<String> = instrs
            .iter()
            .filter_map(|i| i.instr_inf.clone())
            .map(|inf| inf.chars().take(35).collect::<String>())
            .collect();
        mb.add(
            "map-seqb-72",
            "72",
            "Underlying Sender to Receiver Info",
            &lines.join(" / "),
            "UndrlygCstmrCdtTrf/InstrForNxtAgt/InstrInf",
            "InstrInf",
            &lines.join(" / "),
            "mapped",
        );
        Field72 { information: lines }
    });

    let currency_amount = und.instd_amt.as_ref().map(|amt| {
        mb.add(
            "map-seqb-33b",
            "33B",
            "Underlying Currency/Instructed Amount",
            &format!("{} {}", amt.ccy, format_mt_amount(amt.value, &amt.ccy)),
            "UndrlygCstmrCdtTrf/InstdAmt[@Ccy]",
            "InstdAmt",
            &format!("{} {}", amt.ccy, format_mx_amount(amt.value, &amt.ccy)),
            "mapped",
        );
        Field33B {
            currency: amt.ccy.clone(),
            amount: amt.value,
        }
    });

    let sequence_b = MT202SequenceB {
        ordering_customer: Some(ordering_customer),
        ordering_institution,
        intermediary,
        account_with_institution,
        beneficiary_customer: Some(beneficiary_customer),
        remittance_information,
        sender_to_receiver_information,
        currency_amount,
    };

    let msg = MT202 {
        field_20: Field20 {
            reference: reference.clone(),
        },
        field_21: Field21NoOption {
            reference: related_ref,
        },
        field_13c: None,
        field_32a: Field32A {
            value_date,
            currency: amount_ccy,
            amount: amount_val,
        },
        field_52,
        field_53,
        field_54,
        field_56,
        field_57,
        field_58,
        field_72,
        sequence_b: Some(sequence_b),
    };

    let swift = build_swift_message_mt202(
        msg,
        "202",
        &sender,
        &receiver,
        if uetr.is_empty() { None } else { Some(uetr) },
        Some("COV".to_string()),
    );
    let validation = crate::registry::to_validation_summary(&swift.validate());
    let fin = swift.to_mt_message();
    let data = serde_json::to_value(&swift)
        .map_err(|e| ApiError::internal(format!("Failed to serialize MT202 JSON: {e}")))?;

    Ok(MxParseOutcome {
        mt_code: "MT202".to_string(),
        data,
        fin,
        validation,
        mappings: std::mem::take(&mut mb.mappings),
        warnings: std::mem::take(&mut mb.warnings),
    })
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

fn sttlm_instruction(field_53: Option<&Field53SenderCorrespondent>) -> SettlementInstruction71 {
    let mut out = SettlementInstruction71 {
        sttlm_mtd: SettlementMethod1Code1::CodeINDA,
        sttlm_acct: None,
    };
    if let Some(f53) = field_53 {
        let p = party_from_field53(f53);
        if let Some(acct) = &p.party_id {
            out.sttlm_acct = Some(account_cash(acct));
        }
    }
    out
}

fn cov_sttlm_instruction(
    field_53: Option<&Field53SenderCorrespondent>,
) -> cov::SettlementInstruction71 {
    let mut out = cov::SettlementInstruction71 {
        sttlm_mtd: cov::SettlementMethod1Code1::CodeINDA,
        sttlm_acct: None,
    };
    if let Some(f53) = field_53 {
        let p = party_from_field53(f53);
        if let Some(acct) = &p.party_id {
            out.sttlm_acct = Some(cov_account_cash(acct));
        }
    }
    out
}

fn sttlm_to_field53(
    sttlm: &SettlementInstruction71,
    mb: &mut MappingBuilder,
) -> Option<Field53SenderCorrespondent> {
    let acct = sttlm.sttlm_acct.as_ref().and_then(read_cash_account);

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

// COV-module equivalents ------------------------------------------------------

fn cov_bif61_from_bic(bic: &str) -> cov::BranchAndFinancialInstitutionIdentification61 {
    cov::BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: cov::FinancialInstitutionIdentification181 {
            bicfi: Some(bic.to_string()),
            ..Default::default()
        },
    }
}

fn cov_bif62_from_bic(bic: &str) -> cov::BranchAndFinancialInstitutionIdentification62 {
    cov::BranchAndFinancialInstitutionIdentification62 {
        fin_instn_id: cov::FinancialInstitutionIdentification182 {
            bicfi: bic.to_string(),
            ..Default::default()
        },
    }
}

fn cov_bif61_from_party(
    p: &crate::mx::PartyInfo,
) -> cov::BranchAndFinancialInstitutionIdentification61 {
    let clr_sys = if p.bic.is_none() {
        p.party_id
            .clone()
            .map(|id| cov::ClearingSystemMemberIdentification21 {
                clr_sys_id: cov::ClearingSystemIdentification2Choice1 { cd: None },
                mmb_id: id,
            })
    } else {
        None
    };
    cov::BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: cov::FinancialInstitutionIdentification181 {
            bicfi: p.bic.clone(),
            clr_sys_mmb_id: clr_sys,
            lei: None,
            nm: p.name.clone(),
            pstl_adr: (!p.addr_lines.is_empty()).then(|| cov::PostalAddress241 {
                adr_line: Some(p.addr_lines.clone()),
                ..Default::default()
            }),
        },
    }
}

fn cov_party_to_party1352(p: &crate::mx::PartyInfo) -> cov::PartyIdentification1352 {
    cov::PartyIdentification1352 {
        nm: p.name.clone(),
        pstl_adr: (!p.addr_lines.is_empty()).then(|| cov::PostalAddress241 {
            adr_line: Some(p.addr_lines.clone()),
            ..Default::default()
        }),
        id: None,
        ctry_of_res: None,
    }
}

fn cov_party_to_party1353(p: &crate::mx::PartyInfo) -> cov::PartyIdentification1353 {
    cov::PartyIdentification1353 {
        nm: p.name.clone(),
        pstl_adr: (!p.addr_lines.is_empty()).then(|| cov::PostalAddress241 {
            adr_line: Some(p.addr_lines.clone()),
            ..Default::default()
        }),
        id: None,
        ctry_of_res: None,
    }
}

fn cov_account_cash(account: &str) -> cov::CashAccount381 {
    let id = if looks_like_iban(account) {
        cov::AccountIdentification4Choice1 {
            iban: Some(account.to_string()),
            othr: None,
        }
    } else {
        cov::AccountIdentification4Choice1 {
            iban: None,
            othr: Some(cov::GenericAccountIdentification11 {
                id: account.to_string(),
                schme_nm: None,
                issr: None,
            }),
        }
    };
    cov::CashAccount381 {
        id,
        tp: None,
        ccy: None,
        nm: None,
        prxy: None,
    }
}

fn read_cash_account_cov(acct: &cov::CashAccount381) -> Option<String> {
    if let Some(iban) = &acct.id.iban {
        return Some(iban.clone());
    }
    acct.id.othr.as_ref().map(|o| o.id.clone())
}

fn sttlm_to_field53_cov(
    sttlm: &cov::SettlementInstruction71,
    mb: &mut MappingBuilder,
) -> Option<Field53SenderCorrespondent> {
    let acct = sttlm.sttlm_acct.as_ref().and_then(read_cash_account_cov);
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

fn agent_to_field56_cov(
    agt: &cov::BranchAndFinancialInstitutionIdentification61,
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

// Core-module builders --------------------------------------------------------

fn bif61_from_bic(bic: &str) -> BranchAndFinancialInstitutionIdentification61 {
    BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: FinancialInstitutionIdentification181 {
            bicfi: Some(bic.to_string()),
            ..Default::default()
        },
    }
}

fn bif62_from_bic(bic: &str) -> BranchAndFinancialInstitutionIdentification62 {
    BranchAndFinancialInstitutionIdentification62 {
        fin_instn_id:
            mx_message::document::pacs_009_001_08::FinancialInstitutionIdentification182 {
                bicfi: bic.to_string(),
                ..Default::default()
            },
    }
}

fn bif61_from_party(p: &crate::mx::PartyInfo) -> BranchAndFinancialInstitutionIdentification61 {
    let clr_sys = if p.bic.is_none() {
        p.party_id.clone().map(|id| {
            mx_message::document::pacs_009_001_08::ClearingSystemMemberIdentification21 {
                clr_sys_id:
                    mx_message::document::pacs_009_001_08::ClearingSystemIdentification2Choice1 {
                        cd: None,
                    },
                mmb_id: id,
            }
        })
    } else {
        None
    };
    BranchAndFinancialInstitutionIdentification61 {
        fin_instn_id: FinancialInstitutionIdentification181 {
            bicfi: p.bic.clone(),
            clr_sys_mmb_id: clr_sys,
            lei: None,
            nm: p.name.clone(),
            pstl_adr: (!p.addr_lines.is_empty()).then(|| PostalAddress241 {
                adr_line: Some(p.addr_lines.clone()),
                ..Default::default()
            }),
        },
    }
}

fn account_cash(account: &str) -> CashAccount381 {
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

fn read_cash_account(acct: &CashAccount381) -> Option<String> {
    if let Some(iban) = &acct.id.iban {
        return Some(iban.clone());
    }
    acct.id.othr.as_ref().map(|o| o.id.clone())
}

fn derive_parties(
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

fn derive_parties_cov(
    input: &MxDocumentInput,
    instg_bic: Option<&str>,
    instd_bic: Option<&str>,
    mb: &mut MappingBuilder,
) -> (String, String) {
    derive_parties(input, instg_bic, instd_bic, mb)
}

fn build_swift_message_mt202(
    fields: MT202,
    message_type: &str,
    sender: &str,
    receiver: &str,
    uetr: Option<String>,
    validation_flag: Option<String>,
) -> SwiftMessage<MT202> {
    let user_header = if uetr.is_some() || validation_flag.is_some() {
        Some(UserHeader {
            unique_end_to_end_reference: uetr,
            validation_flag,
            ..Default::default()
        })
    } else {
        None
    };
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
        user_header,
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

fn mt_tag_58(f: &Field58) -> &'static str {
    match f {
        Field58::A(_) => "58A",
        Field58::D(_) => "58D",
    }
}

fn mt_tag_59(f: &Field59) -> &'static str {
    match f {
        Field59::A(_) => "59A",
        Field59::F(_) => "59F",
        Field59::NoOption(_) => "59",
    }
}
