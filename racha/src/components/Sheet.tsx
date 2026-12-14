import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Ação extra no cabeçalho (ex.: excluir). */
  headerAction?: ReactNode;
}

/**
 * Painel modal (desliza de baixo no celular, centralizado no computador).
 * Usa o <dialog> nativo: foco preso dentro, Esc fecha e leitores de tela
 * entendem que é um diálogo. Monte só quando for abrir.
 */
export function Sheet({ title, onClose, children, footer, headerAction }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      // Foco no campo principal; sem ele, no próprio painel (e não no botão fechar).
      (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus();
    }
    // Evita que a página role por trás do painel.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      tabIndex={-1}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        // Clique no fundo escurecido (fora do conteúdo) fecha.
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="sheet-header">
        <h2 id={titleId}>{title}</h2>
        {headerAction}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
          <X size={22} />
        </button>
      </div>
      <div className="sheet-body">{children}</div>
      {footer && <div className="sheet-footer">{footer}</div>}
    </dialog>
  );
}
