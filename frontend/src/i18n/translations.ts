export type Locale = 'ko' | 'en' | 'zh' | 'vi';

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
    userHeaderTitle: string;
    userHeaderSubtitle: string;
    uetrLabel: string;
    uetrHint: string;
    generateUuid: string;
    generateUuidTitle: string;
    validationFlagLabel: string;
    validationFlagHint: string;
    validationFlagCustom: string;
    murLabel: string;
    murHint: string;
    bankingPriorityLabel: string;
    bankingPriorityHint: string;
  };
  preview: {
    subtitle: (code: string) => string;
    generate: string;
    copyTitle: string;
    copy: string;
    copied: string;
    copiedAnnouncement: string;
    downloadTitle: string;
    downloadJsonTitle: string;
    emptyState: string;
    inputErrorTitle: string;
    errorPath: (path: string) => string;
    validationPassed: string;
    validationErrors: (count: number) => string;
    warnings: (count: number) => string;
    jumpToField: (tag: string) => string;
    tabFin: string;
    tabJson: string;
    modified: string;
    modifiedTitle: string;
    autoPreview: string;
    autoPreviewTitle: string;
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
      userHeaderTitle: '사용자 헤더 (블록 3)',
      userHeaderSubtitle: 'UETR · 검증 플래그 · MUR 등 선택적 서비스 태그',
      uetrLabel: 'UETR (고유 거래 참조)',
      uetrHint: 'UUID v4 (gpi 태그 121)',
      generateUuid: 'UUID 생성',
      generateUuidTitle: 'UUID v4 자동 생성',
      validationFlagLabel: '검증 플래그',
      validationFlagHint: 'STP / COV / REMIT / RFDD 또는 직접 입력 (8c)',
      validationFlagCustom: '직접 입력',
      murLabel: '메시지 사용자 참조 (MUR)',
      murHint: '최대 16x',
      bankingPriorityLabel: '은행 우선순위',
      bankingPriorityHint: '4!x',
    },
    preview: {
      subtitle: (code) => `생성된 ${code} 전문 원문`,
      generate: '전문 생성',
      copyTitle: '클립보드 복사',
      copy: '복사',
      copied: '복사됨',
      copiedAnnouncement: 'FIN 전문이 클립보드에 복사되었습니다.',
      downloadTitle: '.mt 파일 다운로드',
      downloadJsonTitle: '.json 파일 다운로드',
      emptyState: '상단 [전문 생성] 또는 시나리오 프리셋을 선택해 전문을 생성하세요.',
      inputErrorTitle: '입력 형식 오류',
      errorPath: (path) => `경로: ${path}`,
      validationPassed: 'SWIFT Network Validation 통과',
      validationErrors: (count) => `SWIFT 검증 오류 ${count}건`,
      warnings: (count) => `경고 ${count}건`,
      jumpToField: (tag) => `:${tag}: 필드로 이동`,
      tabFin: 'FIN',
      tabJson: 'JSON',
      modified: '수정됨',
      modifiedTitle: 'FIN 미리보기와 동기화되지 않았습니다. [전문 생성]을 눌러 갱신하세요.',
      autoPreview: '자동 미리보기',
      autoPreviewTitle: '폼 수정 시 약 0.5초 후 자동으로 전문을 생성합니다.',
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
      userHeaderTitle: 'User Header (Block 3)',
      userHeaderSubtitle: 'Optional service tags — UETR, validation flag, MUR, banking priority',
      uetrLabel: 'UETR',
      uetrHint: 'UUID v4 (gpi tag 121)',
      generateUuid: 'Generate UUID',
      generateUuidTitle: 'Generate a new UUID v4',
      validationFlagLabel: 'Validation Flag',
      validationFlagHint: 'STP / COV / REMIT / RFDD or custom (8c)',
      validationFlagCustom: 'Custom',
      murLabel: 'Message User Reference (MUR)',
      murHint: 'max 16x',
      bankingPriorityLabel: 'Banking Priority',
      bankingPriorityHint: '4!x',
    },
    preview: {
      subtitle: (code) => `Generated ${code} FIN message`,
      generate: 'Generate',
      copyTitle: 'Copy to clipboard',
      copy: 'Copy',
      copied: 'Copied',
      copiedAnnouncement: 'FIN message copied to clipboard.',
      downloadTitle: 'Download .mt file',
      downloadJsonTitle: 'Download .json file',
      emptyState: 'Click [Generate] above or select a scenario preset to generate a message.',
      inputErrorTitle: 'Input Format Error',
      errorPath: (path) => `Path: ${path}`,
      validationPassed: 'SWIFT Network Validation Passed',
      validationErrors: (count) =>
        `${count} SWIFT Validation ${count === 1 ? 'Error' : 'Errors'}`,
      warnings: (count) => `${count} ${count === 1 ? 'Warning' : 'Warnings'}`,
      jumpToField: (tag) => `Jump to field :${tag}:`,
      tabFin: 'FIN',
      tabJson: 'JSON',
      modified: 'Modified',
      modifiedTitle: 'Out of sync with the FIN preview. Click Generate to refresh.',
      autoPreview: 'Auto-preview',
      autoPreviewTitle: 'Automatically regenerate the message about 0.5s after form changes.',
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
  zh: {
    common: {
      required: '必填',
      optional: '选填',
      enabled: '已启用',
      disabled: '已停用',
      unused: '未使用',
      unspecified: '未指定',
      delete: '删除',
      cancel: '取消',
      optionalWithHint: (hint) => `选填 · ${hint}`,
      countItems: (count) => `${count} 笔`,
    },
    app: {
      skipToContent: '跳转到正文',
      subtitle: '类型安全的 SWIFT FIN 报文生成、校验与解析工具',
      selectMessageType: '选择报文类型',
      importFin: '导入 FIN 原文',
      uiScaleGroup: '界面缩放',
      scaleCompact: '紧凑',
      scaleNormal: '标准',
      scaleLarge: '放大',
      languageGroup: '语言选择',
      switchToLight: '切换到浅色模式',
      switchToDark: '切换到深色模式',
      light: '浅色',
      dark: '深色',
      scenarioPresets: '场景预设：',
      sampleLoadFailed: '加载样例失败。',
      generateFailed: '生成报文时发生错误。',
      unsupportedMessageType: (code, supported) =>
        `当前界面暂不支持编辑 ${code}。（支持：${supported}）`,
    },
    headerForm: {
      subtitle: '发报/收报行 BIC 及 FIN 路由报头',
      userHeaderTitle: '用户报头（块 3）',
      userHeaderSubtitle: '可选服务标签——UETR、验证标志、MUR、银行优先级',
      uetrLabel: 'UETR（端到端交易参考号）',
      uetrHint: 'UUID v4（gpi 标签 121）',
      generateUuid: '生成 UUID',
      generateUuidTitle: '自动生成新的 UUID v4',
      validationFlagLabel: '验证标志',
      validationFlagHint: 'STP / COV / REMIT / RFDD 或自定义（8c）',
      validationFlagCustom: '自定义',
      murLabel: '消息用户参考号（MUR）',
      murHint: '最多 16x',
      bankingPriorityLabel: '银行优先级',
      bankingPriorityHint: '4!x',
    },
    preview: {
      subtitle: (code) => `生成的 ${code} 报文原文`,
      generate: '生成报文',
      copyTitle: '复制到剪贴板',
      copy: '复制',
      copied: '已复制',
      copiedAnnouncement: 'FIN 报文已复制到剪贴板。',
      downloadTitle: '下载 .mt 文件',
      downloadJsonTitle: '下载 .json 文件',
      emptyState: '请点击上方 [生成报文] 或选择场景预设来生成报文。',
      inputErrorTitle: '输入格式错误',
      errorPath: (path) => `路径：${path}`,
      validationPassed: 'SWIFT 网络校验通过',
      validationErrors: (count) => `${count} 个 SWIFT 校验错误`,
      warnings: (count) => `${count} 个警告`,
      jumpToField: (tag) => `跳转到字段 :${tag}:`,
      tabFin: 'FIN',
      tabJson: 'JSON',
      modified: '已修改',
      modifiedTitle: '与 FIN 预览不同步，请点击 [生成报文] 刷新。',
      autoPreview: '自动预览',
      autoPreviewTitle: '表单变更约 0.5 秒后自动重新生成报文。',
    },
    parseModal: {
      title: '导入 SWIFT FIN 报文（解析）',
      subtitle: '粘贴现有 MT 报文原文，系统将自动解析并填入输入表单。',
      closeAria: '关闭弹窗',
      textareaLabel: 'SWIFT FIN 报文原文',
      emptyError: '请输入 SWIFT FIN 报文原文。',
      parseFailed: '解析时发生错误。',
      parsing: '解析中...',
      applyToForm: '解析并填入表单',
    },
    party: {
      optionalAccountIdPlaceholder: '可选账户/参与方 ID（最多 34 字符，不含 "/"）',
      orderingCustomerDefault: 'Ordering Customer（汇款人）',
      beneficiaryCustomerDefault: 'Beneficiary Customer（收款人）',
    },
  },
  vi: {
    common: {
      required: 'Bắt buộc',
      optional: 'Tùy chọn',
      enabled: 'Đang bật',
      disabled: 'Đã tắt',
      unused: 'Không dùng',
      unspecified: 'Chưa đặt',
      delete: 'Xóa',
      cancel: 'Hủy',
      optionalWithHint: (hint) => `Tùy chọn · ${hint}`,
      countItems: (count) => `${count} mục`,
    },
    app: {
      skipToContent: 'Chuyển đến nội dung chính',
      subtitle: 'Công cụ tạo, kiểm tra và phân tích điện SWIFT FIN an toàn kiểu dữ liệu',
      selectMessageType: 'Chọn loại điện',
      importFin: 'Nhập điện FIN',
      uiScaleGroup: 'Độ thu phóng giao diện',
      scaleCompact: 'Nhỏ gọn',
      scaleNormal: 'Vừa',
      scaleLarge: 'Lớn',
      languageGroup: 'Chọn ngôn ngữ',
      switchToLight: 'Chuyển sang chế độ sáng',
      switchToDark: 'Chuyển sang chế độ tối',
      light: 'Sáng',
      dark: 'Tối',
      scenarioPresets: 'Kịch bản mẫu:',
      sampleLoadFailed: 'Tải mẫu thất bại.',
      generateFailed: 'Đã xảy ra lỗi khi tạo điện.',
      unsupportedMessageType: (code, supported) =>
        `Giao diện hiện chưa hỗ trợ chỉnh sửa ${code}. (Hỗ trợ: ${supported})`,
    },
    headerForm: {
      subtitle: 'BIC ngân hàng gửi/nhận và tiêu đề định tuyến FIN',
      userHeaderTitle: 'Tiêu đề người dùng (Khối 3)',
      userHeaderSubtitle: 'Thẻ dịch vụ tùy chọn — UETR, cờ kiểm tra, MUR, mức ưu tiên ngân hàng',
      uetrLabel: 'UETR (tham chiếu giao dịch duy nhất)',
      uetrHint: 'UUID v4 (thẻ gpi 121)',
      generateUuid: 'Tạo UUID',
      generateUuidTitle: 'Tạo UUID v4 mới',
      validationFlagLabel: 'Cờ kiểm tra',
      validationFlagHint: 'STP / COV / REMIT / RFDD hoặc tùy chỉnh (8c)',
      validationFlagCustom: 'Tùy chỉnh',
      murLabel: 'Tham chiếu người dùng tin (MUR)',
      murHint: 'tối đa 16x',
      bankingPriorityLabel: 'Mức ưu tiên ngân hàng',
      bankingPriorityHint: '4!x',
    },
    preview: {
      subtitle: (code) => `Nội dung điện ${code} đã tạo`,
      generate: 'Tạo điện',
      copyTitle: 'Sao chép vào clipboard',
      copy: 'Sao chép',
      copied: 'Đã sao chép',
      copiedAnnouncement: 'Điện FIN đã được sao chép vào clipboard.',
      downloadTitle: 'Tải tệp .mt',
      downloadJsonTitle: 'Tải tệp .json',
      emptyState: 'Nhấp [Tạo điện] ở trên hoặc chọn kịch bản mẫu để tạo điện.',
      inputErrorTitle: 'Lỗi định dạng dữ liệu nhập',
      errorPath: (path) => `Đường dẫn: ${path}`,
      validationPassed: 'Đạt kiểm tra mạng SWIFT',
      validationErrors: (count) => `${count} lỗi kiểm tra SWIFT`,
      warnings: (count) => `${count} cảnh báo`,
      jumpToField: (tag) => `Chuyển đến trường :${tag}:`,
      tabFin: 'FIN',
      tabJson: 'JSON',
      modified: 'Đã sửa đổi',
      modifiedTitle: 'Chưa đồng bộ với bản xem trước FIN. Nhấp [Tạo điện] để làm mới.',
      autoPreview: 'Tự động xem trước',
      autoPreviewTitle: 'Tự động tạo lại điện khoảng 0,5 giây sau khi biểu mẫu thay đổi.',
    },
    parseModal: {
      title: 'Nhập điện SWIFT FIN (Phân tích)',
      subtitle: 'Dán nội dung điện MT hiện có để tự động phân tích và điền vào biểu mẫu.',
      closeAria: 'Đóng hộp thoại',
      textareaLabel: 'Nội dung điện SWIFT FIN gốc',
      emptyError: 'Vui lòng nhập nội dung điện SWIFT FIN gốc.',
      parseFailed: 'Đã xảy ra lỗi khi phân tích.',
      parsing: 'Đang phân tích...',
      applyToForm: 'Phân tích và điền vào biểu mẫu',
    },
    party: {
      optionalAccountIdPlaceholder: "Số tài khoản / ID tùy chọn (tối đa 34 ký tự, không gồm '/')",
      orderingCustomerDefault: 'Ordering Customer (người chuyển tiền)',
      beneficiaryCustomerDefault: 'Beneficiary Customer (người nhận tiền)',
    },
  },
};
