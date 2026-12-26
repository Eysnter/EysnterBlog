import {
  Home,
  Feather,
  Gem,
  Palette,
  SlidersHorizontal,
  LayoutDashboard,
  Globe2,
  Radio,
  User,
  FileText,
  Archive,
  MessageSquare,
  MessageCircle,
  MessagesSquare,
  Link2,
  Library,
  Clock,
  History,
  Lightbulb,
  Rocket,
  Tv,
  Image as ImageIcon,
  Music2,
  HeartHandshake,
  Receipt,
  Layout as LayoutIcon,
  Blocks,
  FileCode2,
  FolderCog,
  Sparkles,
  Settings,
  Info,
  CalendarClock,
  Users,
  Shield,
  type LucideIcon,
} from 'lucide-react';

export interface AdminNavItem {
  path: string;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
  superuserOnly?: boolean;
  matchPrefixes?: string[];
}

export interface AdminNavGroup {
  id: 'overview' | 'content' | 'life' | 'studio' | 'system';
  title: string;
  icon: LucideIcon;
  accent: string;
  softBg: string;
  description: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: 'overview',
    title: '桌面总览',
    icon: Home,
    accent: '#e07a9a',
    softBg: 'rgba(244, 175, 200, 0.22)',
    description: '站点头条、访问趋势与实时运行脉搏',
    items: [
      { path: '/dashboard', label: '手账桌面', shortLabel: '桌面', icon: LayoutDashboard },
      { path: '/visitors', label: '访客分析', icon: Globe2, superuserOnly: true, matchPrefixes: ['/visitors'] },
      { path: '/live-logs', label: '实时日志', icon: Radio, superuserOnly: true },
      { path: '/profile', label: '个人资料', icon: User },
      { path: '/account-security', label: '账号与安全', icon: Shield },
    ],
  },
  {
    id: 'content',
    title: '创作与互动',
    icon: Feather,
    accent: '#4e9c74',
    softBg: 'rgba(191, 216, 193, 0.34)',
    description: '文章写作、日记随笔、评论审核与友链交流',
    items: [
      { path: '/md-files', label: '博客文章', icon: FileText, matchPrefixes: ['/md-files'] },
      { path: '/archives', label: '归档管理', icon: Archive, matchPrefixes: ['/archives'] },
      { path: '/moments', label: '日记动态', icon: MessageSquare, matchPrefixes: ['/moments', '/diaries'] },
      { path: '/comments', label: '评论与留言', icon: MessagesSquare },
      { path: '/chat-admin', label: '聊天室管理', icon: MessageCircle, superuserOnly: true },
      { path: '/links', label: '友人账', icon: Link2, matchPrefixes: ['/links'] },
      { path: '/resource-links', label: '资源链接', icon: Library, matchPrefixes: ['/resource-links'] },
      { path: '/timelines', label: '时间线', icon: Clock, matchPrefixes: ['/timelines'] },
      { path: '/changelogs', label: '更新日志', icon: History },
    ],
  },
  {
    id: 'life',
    title: '个人与收藏',
    icon: Gem,
    accent: '#8a72c8',
    softBg: 'rgba(220, 204, 247, 0.36)',
    description: '技能树、开源项目、追番相册、音乐馆与账单',
    items: [
      { path: '/skills', label: '技能管理', icon: Lightbulb, matchPrefixes: ['/skills'] },
      { path: '/projects', label: '项目管理', icon: Rocket, matchPrefixes: ['/projects'] },
      { path: '/anime-watchlist', label: '追番追剧', icon: Tv, matchPrefixes: ['/anime-watchlist'] },
      { path: '/albums', label: '相册画廊', icon: ImageIcon, matchPrefixes: ['/albums'] },
      { path: '/music', label: '音乐馆', icon: Music2 },
      { path: '/sponsors', label: '赞助鸣谢', icon: HeartHandshake, matchPrefixes: ['/sponsors'] },
      { path: '/bills', label: '建站账单', icon: Receipt },
    ],
  },
  {
    id: 'studio',
    title: '装扮工坊',
    icon: Palette,
    accent: '#c97b53',
    softBg: 'rgba(255, 216, 190, 0.4)',
    description: '前台皮肤、排版卡片、页面组件与高级配置',
    items: [
      { path: '/appearance?tab=theme', label: '主题与背景', icon: Palette, superuserOnly: true },
      { path: '/appearance?tab=layout', label: '布局与卡片', icon: LayoutIcon, superuserOnly: true },
      { path: '/appearance?tab=widgets', label: '页面组件', icon: Blocks, superuserOnly: true },
      { path: '/appearance?tab=article', label: '字体与文章', icon: FileCode2, superuserOnly: true },
      { path: '/appearance?tab=manage', label: '高级与配置', icon: FolderCog, superuserOnly: true },
    ],
  },
  {
    id: 'system',
    title: '小屋设置',
    icon: SlidersHorizontal,
    accent: '#4a85b8',
    softBg: 'rgba(216, 238, 255, 0.45)',
    description: '后台形态皮肤、站点基础配置与系统维护',
    items: [
      { path: '/admin-style', label: '后台样式', icon: Sparkles, superuserOnly: true },
      { path: '/site-config', label: '网站配置', icon: Settings, superuserOnly: true },
      { path: '/about-files', label: '关于文件', icon: Info, superuserOnly: true },
      { path: '/scheduled-tasks', label: '定时任务', icon: CalendarClock, superuserOnly: true },
      { path: '/users', label: '用户管理', icon: Users, superuserOnly: true, matchPrefixes: ['/users'] },
      { path: '/admin', label: '系统管理', icon: Shield, superuserOnly: true },
    ],
  },
];

export function isNavItemActive(item: AdminNavItem, pathname: string, search: string): boolean {
  if (item.path.includes('?')) {
    const [targetPath, queryStr] = item.path.split('?');
    if (pathname !== targetPath) return false;
    const targetParams = new URLSearchParams(queryStr);
    const currentParams = new URLSearchParams(search);
    const tab = targetParams.get('tab');
    const currentTab = currentParams.get('tab') || 'theme';
    return tab === currentTab;
  }
  if (pathname === item.path) return true;
  if (item.matchPrefixes) {
    return item.matchPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  }
  return false;
}

export function resolveActiveNavGroup(
  pathname: string,
  search: string,
  isSuperuser: boolean,
): AdminNavGroup {
  const visibleGroups = ADMIN_NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.superuserOnly || isSuperuser),
  })).filter((g) => g.items.length > 0);

  for (const group of visibleGroups) {
    if (group.items.some((item) => isNavItemActive(item, pathname, search))) {
      return group;
    }
  }
  return visibleGroups[0] || ADMIN_NAV_GROUPS[0];
}
