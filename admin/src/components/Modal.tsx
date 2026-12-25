import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import './Modal.css';

// Portal out of scroll containers: backdrop-filter/transform on an ancestor
// establishes a containing block even for position:fixed descendants.
function ModalFrame({ children, labelledBy, describedBy, onCancel, alert = false }: {
  children: ReactNode; labelledBy: string; describedBy: string; onCancel: () => void; alert?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),[tabindex="0"]'));
    (dialog.querySelector<HTMLElement>('[data-modal-initial-focus]') || focusable()[0] || dialog).focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancelRef.current();
      } else if (event.key === 'Tab') {
        const items = focusable(), first = items[0], last = items.at(-1);
        if (!first || !last) { event.preventDefault(); return; }
        const active = document.activeElement;
        if (event.shiftKey && (active === first || !dialog.contains(active))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (active === last || !dialog.contains(active))) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', keydown, true);
    return () => {
      document.removeEventListener('keydown', keydown, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className="modal-backdrop" onClick={onCancel}>
      <div ref={dialogRef} className="modal-dialog" role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} tabIndex={-1} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>, document.fullscreenElement || document.body
  );
}

export interface ConfirmModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title = '提示确认',
  message,
  confirmText = '确定',
  cancelText = '取消',
  variant = 'warning',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const labelId = useId(), descriptionId = useId();
  if (!isOpen) return null;

  return (
    <ModalFrame labelledBy={labelId} describedBy={descriptionId} onCancel={onCancel} alert={variant === 'danger'}>
        <div className="modal-header">
          <div className="modal-title-group">
            <div className={`modal-icon modal-icon-${variant}`}>
              {variant === 'danger' && <AlertCircle size={20} />}
              {variant === 'warning' && <AlertTriangle size={20} />}
              {variant === 'info' && <Info size={20} />}
            </div>
            <h3 className="modal-title" id={labelId}>{title}</h3>
          </div>
          <button type="button" className="modal-close-btn" onClick={onCancel} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p id={descriptionId}>{message}</p>
        </div>

        <div className="modal-footer">
          <button type="button" className="wc-btn wc-btn-secondary" onClick={onCancel} data-modal-initial-focus>
            {cancelText}
          </button>
          <button
            type="button"
            className={`wc-btn ${variant === 'danger' ? 'wc-btn-danger' : 'wc-btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
    </ModalFrame>
  );
}

export interface PromptModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: (val: string) => void;
  onCancel: () => void;
}

export function PromptModal(props: PromptModalProps) {
  return props.isOpen ? <PromptContent key={props.defaultValue} {...props} /> : null;
}

function PromptContent({
  title = '请输入',
  message,
  placeholder = '',
  defaultValue = '',
  confirmText = '确定',
  cancelText = '取消',
  onConfirm,
  onCancel,
}: PromptModalProps) {
  const [val, setVal] = useState(defaultValue);
  const labelId = useId(), descriptionId = useId();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(val);
  };

  return (
    <ModalFrame labelledBy={labelId} describedBy={descriptionId} onCancel={onCancel}>
        <form onSubmit={handleSubmit}>
          <div className="modal-header">
            <div className="modal-title-group">
              <div className="modal-icon modal-icon-info">
                <Info size={20} />
              </div>
              <h3 className="modal-title" id={labelId}>{title}</h3>
            </div>
            <button type="button" className="modal-close-btn" onClick={onCancel} aria-label="关闭">
              <X size={16} />
            </button>
          </div>

          <div className="modal-body">
            <p id={descriptionId}>{message}</p>
            <input
              data-modal-initial-focus
              type="text"
              className="modal-input"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={placeholder}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="wc-btn wc-btn-secondary" onClick={onCancel}>
              {cancelText}
            </button>
            <button type="submit" className="wc-btn wc-btn-primary">
              {confirmText}
            </button>
          </div>
        </form>
    </ModalFrame>
  );
}
