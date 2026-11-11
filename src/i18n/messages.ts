export type Locale = 'zh' | 'en'

export const messages = {
  zh: {
    brandName: 'Pedrocchi',
    appName: '社交媒体中枢',
    navAria: '主导航',
    primaryAria: '主导航区域',
    nav: {
      overview: '总览',
      contentPlanner: '内容规划',
      analytics: '数据分析',
      creators: '创作者',
      reports: '报告',
      settings: '设置',
    },
    sidebarFooter: '本地工作区 · 建议定期备份',
    workspaceName: 'Pedrocchi 工作区',
    workspaceHint: '临时本地品牌上下文 · 时区待确认',
    openNav: '打开导航',
    dateRange: '日期范围',
    last7Days: '近 7 天',
    search: '搜索',
    localFirst: '本地优先',
    language: '语言',
    chinese: '中文',
    english: 'English',
    phase0Title: 'Phase 0 占位页',
    phase0Body: '业务数据与持久化尚未接入。',
    pages: {
      overview: {
        title: '总览',
        description: 'KPI 卡片、趋势图与待关注日程将显示在这里。',
        hint: '仪表盘指标将在 Phase 4 实现。',
      },
      contentPlanner: {
        title: '内容规划',
        description: '表格化内容规划、筛选与批量操作。',
        hint: '规划器 CRUD 与表格交互将在 Phase 2 实现。',
      },
      analytics: {
        title: '数据分析',
        description: '平台、内容类型、活动与创作者表现分析。',
        hint: '指标聚合与图表将在 Phase 4 实现。',
      },
      creators: {
        title: '创作者',
        description: '创作者目录与带样本量控制的排名。',
        hint: '创作者管理随 Phase 1 数据与 Phase 4 排名落地。',
      },
      reports: {
        title: '报告',
        description: '周报/月报预览与 PDF 导出。',
        hint: '规则洞察与 PDF 报告将在 Phase 5 实现。',
      },
      settings: {
        title: '设置',
        description: '工作区默认项、时区、周起始、备份恢复与演示数据。',
        hint: '持久化与备份设置将在 Phase 1 实现。',
      },
    },
  },
  en: {
    brandName: 'Pedrocchi',
    appName: 'Social Media Hub',
    navAria: 'Main',
    primaryAria: 'Primary',
    nav: {
      overview: 'Overview',
      contentPlanner: 'Content Planner',
      analytics: 'Analytics',
      creators: 'Creators',
      reports: 'Reports',
      settings: 'Settings',
    },
    sidebarFooter: 'Local workspace · backup recommended',
    workspaceName: 'Pedrocchi workspace',
    workspaceHint: 'Provisional local brand context · timezone TBD',
    openNav: 'Open navigation',
    dateRange: 'Date range',
    last7Days: 'Last 7 days',
    search: 'Search',
    localFirst: 'Local-first',
    language: 'Language',
    chinese: '中文',
    english: 'English',
    phase0Title: 'Phase 0 placeholder',
    phase0Body: 'No business data or persistence is wired yet.',
    pages: {
      overview: {
        title: 'Overview',
        description: 'KPI cards, trends, and schedule attention views will live here.',
        hint: 'Dashboard metrics arrive in Phase 4.',
      },
      contentPlanner: {
        title: 'Content Planner',
        description: 'Spreadsheet-style planning, filters, and bulk actions for social posts.',
        hint: 'Planner CRUD and table interactions arrive in Phase 2.',
      },
      analytics: {
        title: 'Analytics',
        description: 'Platform, content-type, campaign, and creator performance analysis.',
        hint: 'Metric aggregations and charts arrive in Phase 4.',
      },
      creators: {
        title: 'Creators',
        description: 'Creator directory and ranking with sample-size controls.',
        hint: 'Creator management builds with Phase 1 data and Phase 4 ranking.',
      },
      reports: {
        title: 'Reports',
        description: 'Weekly and monthly performance reports with PDF preview/export.',
        hint: 'Rule insights and PDF reporting arrive in Phase 5.',
      },
      settings: {
        title: 'Settings',
        description: 'Workspace defaults, timezone, week start, backup/restore, and demo data.',
        hint: 'Persistence and backup settings arrive with Phase 1.',
      },
    },
  },
} as const

export type Messages = (typeof messages)[Locale]

export const defaultLocale: Locale = 'zh'
