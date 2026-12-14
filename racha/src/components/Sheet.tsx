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
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        // Navegadores antigos (iOS < 15.4) não têm <dialog>: vira um painel fixo comum.
        dialog.setAttribute('open', '');
        dialog.classList.add('sheet-fallback');
      }
      // Foco no campo principal; sem ele, no próprio painel (e não no botão fechar).
      (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus();
    }
    // Evita que a página role por trás do painel.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const stopFollowingKeyboard = dialog ? followKeyboard(dialog) : undefined;
    return () => {
      document.body.style.overflow = overflow;
      stopFollowingKeyboard?.();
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

/**
 * Mantém o painel inteiro acima do teclado virtual. No iPhone (e em navegadores
 * que não redimensionam a página quando o teclado abre), o teclado cobre a
 * parte de baixo da tela sem mudar o tamanho da página: sem isto, o botão
 * Salvar e os últimos campos ficam escondidos atrás dele.
 */
function followKeyboard(dialog: HTMLElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  let frame = 0;
  const update = () => {
    frame = 0;
    // Com zoom de pinça a área visível também encolhe; aí não mexe em nada.
    const zoomed = Math.abs(viewport.scale - 1) > 0.01;
    const height = zoomed ? window.innerHeight : viewport.height;
    const hidden = zoomed ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    dialog.style.setProperty('--viewport-height', `${Math.round(height)}px`);
    dialog.style.setProperty('--keyboard-height', `${Math.round(hidden)}px`);
    dialog.classList.add('sheet-follows-viewport');
    // O painel encolheu: garante que o campo em edição continue à vista.
    const active = document.activeElement;
    if (hidden > 0 && active instanceof HTMLElement && active !== dialog && dialog.contains(active)) {
      active.scrollIntoView({ block: 'nearest' });
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  update();
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', schedule);
    viewport.removeEventListener('scroll', schedule);
  };
}
