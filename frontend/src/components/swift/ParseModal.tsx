import { useEffect, useId, useRef, useState } from 'react';
import { FileCode2, Sparkles, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

type ImportMode = 'fin' | 'mx';

const SAMPLE_MX_XML: Record<'pacs.008' | 'pacs.009' | 'camt.053', string> = {
  'pacs.008': `<?xml version="1.0" encoding="UTF-8"?>
<Envelope xmlns="urn:swift:xsd:envelope">
  <AppHdr xmlns="urn:iso:std:iso:20022:tech:xsd:head.001.001.02">
    <Fr><FIId><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></FIId></Fr>
    <To><FIId><FinInstnId><BICFI>CHASUS33XXX</BICFI></FinInstnId></FIId></To>
    <BizMsgIdr>PAY20261220001</BizMsgIdr>
    <MsgDefIdr>pacs.008.001.08</MsgDefIdr>
    <BizSvc>swift.cbprplus.02</BizSvc>
    <CreDt>2026-12-20T09:00:00Z</CreDt>
  </AppHdr>
  <Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08">
    <FIToFICstmrCdtTrf>
      <GrpHdr>
        <MsgId>PAY20261220001</MsgId>
        <CreDtTm>2026-12-20T09:00:00Z</CreDtTm>
        <NbOfTxs>1</NbOfTxs>
        <SttlmInf><SttlmMtd>INDA</SttlmMtd></SttlmInf>
      </GrpHdr>
      <CdtTrfTxInf>
        <PmtId>
          <InstrId>PAY20261220001</InstrId>
          <EndToEndId>E2E20261220001</EndToEndId>
          <UETR>3e20da9a-079e-4f9c-8e5e-1c2b3a4d5e6f</UETR>
        </PmtId>
        <IntrBkSttlmAmt Ccy="USD">12500.50</IntrBkSttlmAmt>
        <IntrBkSttlmDt>2026-12-20</IntrBkSttlmDt>
        <ChrgBr>SHAR</ChrgBr>
        <InstgAgt><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></InstgAgt>
        <InstdAgt><FinInstnId><BICFI>CHASUS33XXX</BICFI></FinInstnId></InstdAgt>
        <Dbtr>
          <Nm>ACME CORPORATION</Nm>
          <PstlAdr><AdrLine>123 MAIN STREET</AdrLine><AdrLine>FRANKFURT DE</AdrLine></PstlAdr>
        </Dbtr>
        <DbtrAcct><Id><IBAN>DE89370400440532013000</IBAN></Id></DbtrAcct>
        <DbtrAgt><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></DbtrAgt>
        <CdtrAgt><FinInstnId><BICFI>CHASUS33XXX</BICFI></FinInstnId></CdtrAgt>
        <Cdtr>
          <Nm>GLOBAL IMPORTS INC</Nm>
          <PstlAdr><AdrLine>456 MARKET STREET</AdrLine><AdrLine>NEW YORK US</AdrLine></PstlAdr>
        </Cdtr>
        <CdtrAcct><Id><Othr><Id>US64SVBKUS6S3300958879</Id></Othr></Id></CdtrAcct>
        <RmtInf><Ustrd>INVOICE INV-2026-001</Ustrd></RmtInf>
      </CdtTrfTxInf>
    </FIToFICstmrCdtTrf>
  </Document>
</Envelope>`,
  'pacs.009': `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.009.001.08">
  <FICdtTrf>
    <GrpHdr>
      <MsgId>FI20261220001</MsgId>
      <CreDtTm>2026-12-20T09:00:00Z</CreDtTm>
      <NbOfTxs>1</NbOfTxs>
      <SttlmInf><SttlmMtd>INDA</SttlmMtd></SttlmInf>
    </GrpHdr>
    <CdtTrfTxInf>
      <PmtId>
        <InstrId>FI20261220001</InstrId>
        <EndToEndId>REL20261220001</EndToEndId>
        <UETR>8a562c67-ca16-48ba-b074-65581be6f001</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="EUR">250000.00</IntrBkSttlmAmt>
      <IntrBkSttlmDt>2026-12-20</IntrBkSttlmDt>
      <InstgAgt><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></InstgAgt>
      <InstdAgt><FinInstnId><BICFI>BNPAFRPPXXX</BICFI></FinInstnId></InstdAgt>
      <Dbtr><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></Dbtr>
      <Cdtr><FinInstnId><BICFI>BNPAFRPPXXX</BICFI></FinInstnId></Cdtr>
    </CdtTrfTxInf>
  </FICdtTrf>
</Document>`,
  'camt.053': `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
  <BkToCstmrStmt>
    <GrpHdr>
      <MsgId>STMT20261220001</MsgId>
      <CreDtTm>2026-12-20T18:00:00Z</CreDtTm>
    </GrpHdr>
    <Stmt>
      <Id>STMT20261220001</Id>
      <ElctrncSeqNb>1</ElctrncSeqNb>
      <LglSeqNb>1</LglSeqNb>
      <CreDtTm>2026-12-20T18:00:00Z</CreDtTm>
      <Acct>
        <Id><IBAN>DE89370400440532013000</IBAN></Id>
        <Ccy>EUR</Ccy>
        <Svcr><FinInstnId><BICFI>DEUTDEFFXXX</BICFI></FinInstnId></Svcr>
      </Acct>
      <Bal>
        <Tp><CdOrPrtry><Cd>OPBD</Cd></CdOrPrtry></Tp>
        <Amt Ccy="EUR">100000.00</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Dt><Dt>2026-12-20</Dt></Dt>
      </Bal>
      <Bal>
        <Tp><CdOrPrtry><Cd>CLBD</Cd></CdOrPrtry></Tp>
        <Amt Ccy="EUR">115000.00</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Dt><Dt>2026-12-20</Dt></Dt>
      </Bal>
      <Ntry>
        <Amt Ccy="EUR">15000.00</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <Sts><Cd>BOOK</Cd></Sts>
        <BookgDt><Dt>2026-12-20</Dt></BookgDt>
        <ValDt><Dt>2026-12-20</Dt></ValDt>
        <AcctSvcrRef>BANKREF001</AcctSvcrRef>
        <BkTxCd><Prtry><Cd>NTRF</Cd></Prtry></BkTxCd>
        <NtryDtls>
          <TxDtls>
            <Refs><EndToEndId>CUSTREF001</EndToEndId></Refs>
            <RmtInf><Ustrd>WIRE TRANSFER FROM ACME</Ustrd></RmtInf>
          </TxDtls>
        </NtryDtls>
      </Ntry>
    </Stmt>
  </BkToCstmrStmt>
</Document>`,
};

interface ParseModalProps {
  open: boolean;
  onClose: () => void;
  onParse: (raw: string) => Promise<void>;
  onParseMx: (xml: string, targetMt?: string) => Promise<void>;
}

export function ParseModal({ open, onClose, onParse, onParseMx }: ParseModalProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<ImportMode>('fin');
  const [raw, setRaw] = useState('');
  const [targetMt, setTargetMt] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textareaId = useId();
  const targetMtId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleModeChange = (next: ImportMode) => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async () => {
    if (!raw.trim()) {
      setError(mode === 'fin' ? t.parseModal.emptyError : t.parseModal.mxEmptyError);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (mode === 'fin') {
        await onParse(raw);
      } else {
        await onParseMx(raw, targetMt || undefined);
      }
      setRaw('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.parseModal.parseFailed);
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, unknown>)}
      className="m-auto w-[min(46rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/60 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:backdrop:bg-black/70"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <FileCode2 aria-hidden="true" className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h1 id={titleId} className="text-base font-bold text-slate-900 dark:text-slate-100">
              {mode === 'fin' ? t.parseModal.title : t.parseModal.mxTitle}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {mode === 'fin' ? t.parseModal.subtitle : t.parseModal.mxSubtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.parseModal.closeAria}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 dark:focus-visible:outline-indigo-400"
        >
          <X aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>

      {/* Mode Switcher: FIN vs MX XML */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
        <div
          role="tablist"
          className="inline-flex items-center rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-900"
        >
          {(['fin', 'mx'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => handleModeChange(id)}
              className={`inline-flex h-7 items-center whitespace-nowrap rounded-md px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-indigo-400 ${
                mode === id
                  ? 'bg-white text-indigo-700 shadow-xs dark:bg-indigo-600 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {id === 'fin' ? t.parseModal.modeFin : t.parseModal.modeMx}
            </button>
          ))}
        </div>

        {mode === 'mx' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-amber-500" />
              {t.parseModal.loadSampleMx}:
            </span>
            {(['pacs.008', 'pacs.009', 'camt.053'] as const).map((sampleKey) => (
              <button
                key={sampleKey}
                type="button"
                onClick={() => {
                  setRaw(SAMPLE_MX_XML[sampleKey]);
                  setError(null);
                }}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-medium text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-600/20"
              >
                {sampleKey}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3 p-6">
        {mode === 'mx' && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={targetMtId}
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t.parseModal.targetMtLabel}
            </label>
            <select
              id={targetMtId}
              value={targetMt}
              onChange={(e) => setTargetMt(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">{t.parseModal.targetMtAuto}</option>
              <option value="MT940">MT940</option>
              <option value="MT950">MT950</option>
            </select>
          </div>
        )}

        <label htmlFor={textareaId} className="sr-only">
          {mode === 'fin' ? t.parseModal.textareaLabel : t.parseModal.mxTextareaLabel}
        </label>
        <textarea
          id={textareaId}
          autoFocus
          spellCheck={false}
          autoCorrect="off"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={
            mode === 'fin'
              ? '{1:F01BANKDEFFAXXX0001000001}{2:I300CHASUS33XXXXN}{4:\n:15A:\n:20:FX123456\n...\n-}'
              : '<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.08">\n  <FIToFICstmrCdtTrf>...</FIToFICstmrCdtTrf>\n</Document>'
          }
          className="h-64 w-full rounded-xl border border-slate-300 bg-slate-50 p-4 font-mono text-sm leading-relaxed text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-600 dark:focus-visible:outline-indigo-400"
        />

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
        <button
          type="button"
          onClick={() => {
            setRaw('');
            setError(null);
          }}
          disabled={!raw}
          className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          {t.parseModal.clear}
        </button>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:outline-indigo-400"
          >
            {t.common.cancel}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 dark:focus-visible:outline-indigo-400"
          >
            {loading ? t.parseModal.parsing : t.parseModal.applyToForm}
          </button>
        </div>
      </div>
    </dialog>
  );
}
