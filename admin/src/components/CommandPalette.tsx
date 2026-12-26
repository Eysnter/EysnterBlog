import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Sun, Moon, type LucideIcon } from 'lucide-react';
import { ADMIN_NAV_GROUPS } from '../config/adminNavigation';
import { getTheme, setTheme } from '../utils/theme';
import './CommandPalette.css';

interface CommandItem {
  id: string;
  title: string;
  category: string;
  icon: LucideIcon;
  action: () => void;
  // 超管专属页面的导航项，非超管用户不展示
  superuserOnly?: boolean;
  keywords?: string;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  isSuperuser: boolean;
}

export default function CommandPalette(props: CommandPaletteProps) {
  return props.isOpen ? <OpenPalette {...props} /> : null;
}

function OpenPalette({ onClose, isSuperuser }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, []);

  const runAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  const commands: CommandItem[] = [
    // 快速动作
    {
      id: 'action-new-md',
      title: '新建文章 (Markdown)',
      category: '快速动作',
      icon: Plus,
      action: () => runAndClose(() => navigate('/md-files/new')),
    },
    {
      id: 'action-new-diary',
      title: '写新日记',
      category: '快速动作',
      icon: Plus,
      action: () => runAndClose(() => navigate('/diaries/new')),
    },
    {
      id: 'action-theme-toggle',
      title: '切换深色 / 浅色模式',
      category: '系统快捷',
      icon: getTheme() === 'dark' ? Sun : Moon,
      action: () =>
        runAndClose(() => {
          const next = getTheme() === 'dark' ? 'light' : 'dark';
          setTheme(next);
        }),
    },
    ...ADMIN_NAV_GROUPS.flatMap(group => group.items.map(item => ({
      id: 'nav-' + item.path,
      title: item.label,
      category: group.title,
      icon: item.icon,
      superuserOnly: item.superuserOnly,
      keywords: item.path + ' ' + (item.shortLabel || '') +
        (item.path === '/moments' ? ' 日记 Diaries' : item.path === '/dashboard' ? ' 仪表板 Dashboard' :
          item.path === '/md-files' ? ' Markdown' : item.path === '/appearance?tab=widgets' ? ' 页面组件编排 Page Widgets' : ''),
      action: () => runAndClose(() => navigate(item.path)),
    }))),
  ];

  const filtered = commands.filter(
    (cmd) =>
      (!cmd.superuserOnly || isSuperuser) &&
      (cmd.title.toLowerCase().includes(query.toLowerCase()) ||
        cmd.category.toLowerCase().includes(query.toLowerCase()) ||
        (cmd.keywords || '').toLowerCase().includes(query.toLowerCase()))
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % (filtered.length || 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % (filtered.length || 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        filtered[selectedIndex].action();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };


  return (
    <div className="cmd-palette-backdrop" onClick={onClose}>
      <div
        className="cmd-palette-dialog"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="cmd-palette-header">
          <Search size={18} className="cmd-palette-icon" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-palette-input"
            placeholder="搜索页面或输入命令..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <span className="cmd-palette-shortcut-badge">ESC 关闭</span>
        </div>

        <div className="cmd-palette-list">
          {filtered.length === 0 ? (
            <div className="wc-empty" style={{ padding: '2rem 1rem' }}>
              未找到匹配的命令或页面
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={item.id}
                  className={`cmd-palette-item ${isSelected ? 'selected' : ''}`}
                  onClick={item.action}
                  onMouseEnter={() => setSelectedIndex(idx)}
                >
                  <div className="cmd-palette-item-left">
                    <span className="cmd-palette-item-icon">
                      <Icon size={16} />
                    </span>
                    <span>{item.title}</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', opacity: 0.6 }}>{item.category}</span>
                </div>
              );
            })
          )}
        </div>

        <div className="cmd-palette-footer">
          <div className="cmd-palette-keys">
            <span>
              <span className="cmd-key">↑</span> <span className="cmd-key">↓</span> 选择
            </span>
            <span>
              <span className="cmd-key">↵</span> 跳转
            </span>
          </div>
          <span>Eysnter Command Palette</span>
        </div>
      </div>
    </div>
  );
}
