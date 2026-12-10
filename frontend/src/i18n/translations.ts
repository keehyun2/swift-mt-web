export type Locale = 'ko' | 'en';

export interface Translations {
  common: {
    required: string;
    optional: string;
    enabled: string;
    disabled: string;
    unused: string;
    unspecified: string;
    delete: string;
    cancel: string;
    optionalWithHint: (hint: string) => string;
    countItems: (count: number) => string;
  };
  app: {
    skipToContent: string;
    subtitle: string;
    selectMessageType: string;
    importFin: string;
    uiScaleGroup: string;
    scaleCompact: string;
    scaleNormal: string;
    scaleLarge: string;
    languageGroup: string;
    switchToLight: string;
    switchToDark: string;
    light: string;
    dark: string;
    scenarioPresets: string;
    sampleLoadFailed: string;
    generateFailed: string;
    unsupportedMessageType: (code: string, supported: string) => string;
  };
  headerForm: {
    subtitle: string;
  };
  preview: {
    subtitle: (code: string) => string;
    generate: string;
    copyTitle: string;
    copy: string;
    copied: string;
    copiedAnnouncement: string;
    downloadTitle: string;
    emptyState: string;
    inputErrorTitle: string;
    errorPath: (path: string) => string;
    validationPassed: string;
    validationErrors: (count: number) => string;
  };
  parseModal: {
    title: string;
    subtitle: string;
    closeAria: string;
    textareaLabel: string;
    emptyError: string;
    parseFailed: string;
    parsing: string;
    applyToForm: string;
  };
  party: {
    optionalAccountIdPlaceholder: string;
    orderingCustomerDefault: string;
    beneficiaryCustomerDefault: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  ko: {
    common: {
      required: '필수',
      optional: '선택',
      enabled: '사용 중',
      disabled: '비활성',
      unused: '미사용',
      unspecified: '미지정',
      delete: '삭제',
      cancel: '취소',
      optionalWithHint: (hint) => `선택 · ${hint}`,
      countItems: (count) => `${count}건`,
    },
    app: {
      skipToContent: '본문으로 건너뛰기',
      subtitle: 'Type-safe SWIFT FIN 전문 생성 · 검증 · 파싱 도구',
      selectMessageType: '메시지 유형 선택',
      importFin: 'FIN 원문 가져오기',
      uiScaleGroup: '화면 크기 조절',
      scaleCompact: '작게',
      scaleNormal: '보통',
      scaleLarge: '크게',
      languageGroup: '언어 선택',
      switchToLight: '라이트 모드로 전환',
      switchToDark: '다크 모드로 전환',
      light: '라이트',
      dark: '다크',
      scenarioPresets: '시나리오 프리셋:',
      sampleLoadFailed: '샘플 로드에 실패했습니다.',
      generateFailed: '전문 생성 중 오류가 발생했습니다.',
      unsupportedMessageType: (code, supported) =>
        `현재 UI는 ${code} 편집을 아직 지원하지 않습니다. (지원: ${supported})`,
    },
    headerForm: {
      subtitle: '발신/수신 기관 BIC 및 FIN 라우팅 헤더',
    },
    preview: {
      subtitle: (code) => `생성된 ${code} 전문 원문`,
      generate: '전문 생성',
      copyTitle: '클립보드 복사',
      copy: '복사',
      copied: '복사됨',
      copiedAnnouncement: 'FIN 전문이 클립보드에 복사되었습니다.',
      downloadTitle: '.mt 파일 다운로드',
      emptyState: '상단 [전문 생성] 또는 시나리오 프리셋을 선택해 전문을 생성하세요.',
      inputErrorTitle: '입력 형식 오류',
      errorPath: (path) => `경로: ${path}`,
      validationPassed: 'SWIFT Network Validation 통과',
      validationErrors: (count) => `SWIFT 검증 오류 ${count}건`,
    },
    parseModal: {
      title: 'SWIFT FIN 전문 가져오기 (Parse)',
      subtitle: '기존 MT 전문 원문을 붙여넣으면 자동으로 파싱해 입력 폼에 채워 넣습니다.',
      closeAria: '모달 닫기',
      textareaLabel: 'SWIFT FIN 전문 원문',
      emptyError: 'SWIFT FIN 전문 원문을 입력하세요.',
      parseFailed: '파싱 중 오류가 발생했습니다.',
      parsing: '파싱 중...',
      applyToForm: '파싱 후 폼에 반영',
    },
    party: {
      optionalAccountIdPlaceholder: "Optional Account / Party ID (max 34자, '/' 제외)",
      orderingCustomerDefault: 'Ordering Customer (송금인)',
      beneficiaryCustomerDefault: 'Beneficiary Customer (수취인)',
    },
  },
  en: {
    common: {
      required: 'Required',
      optional: 'Optional',
      enabled: 'Enabled',
      disabled: 'Disabled',
      unused: 'None',
      unspecified: 'Not set',
      delete: 'Remove',
      cancel: 'Cancel',
      optionalWithHint: (hint) => `Optional · ${hint}`,
      countItems: (count) => `${count} ${count === 1 ? 'item' : 'items'}`,
    },
    app: {
      skipToContent: 'Skip to main content',
      subtitle: 'Type-safe SWIFT FIN message generator, validator & parser',
      selectMessageType: 'Select message type',
      importFin: 'Import FIN',
      uiScaleGroup: 'UI scale',
      scaleCompact: 'Compact',
      scaleNormal: 'Normal',
      scaleLarge: 'Large',
      languageGroup: 'Language',
      switchToLight: 'Switch to light mode',
      switchToDark: 'Switch to dark mode',
      light: 'Light',
      dark: 'Dark',
      scenarioPresets: 'Scenario presets:',
      sampleLoadFailed: 'Failed to load sample.',
      generateFailed: 'Failed to generate message.',
      unsupportedMessageType: (code, supported) =>
        `This UI does not yet support editing ${code}. (Supported: ${supported})`,
    },
    headerForm: {
      subtitle: 'Sender/Receiver BIC and FIN routing headers',
    },
    preview: {
      subtitle: (code) => `Generated ${code} FIN message`,
      generate: 'Generate',
      copyTitle: 'Copy to clipboard',
      copy: 'Copy',
      copied: 'Copied',
      copiedAnnouncement: 'FIN message copied to clipboard.',
      downloadTitle: 'Download .mt file',
      emptyState: 'Click [Generate] above or select a scenario preset to generate a message.',
      inputErrorTitle: 'Input Format Error',
      errorPath: (path) => `Path: ${path}`,
      validationPassed: 'SWIFT Network Validation Passed',
      validationErrors: (count) =>
        `${count} SWIFT Validation ${count === 1 ? 'Error' : 'Errors'}`,
    },
    parseModal: {
      title: 'Import SWIFT FIN Message (Parse)',
      subtitle: 'Paste a raw MT message to automatically parse and populate the form.',
      closeAria: 'Close modal',
      textareaLabel: 'Raw SWIFT FIN message',
      emptyError: 'Please enter a raw SWIFT FIN message.',
      parseFailed: 'Failed to parse message.',
      parsing: 'Parsing...',
      applyToForm: 'Parse & Apply',
    },
    party: {
      optionalAccountIdPlaceholder: "Optional Account / Party ID (max 34 chars, excl. '/')",
      orderingCustomerDefault: 'Ordering Customer',
      beneficiaryCustomerDefault: 'Beneficiary Customer',
    },
  },
};
