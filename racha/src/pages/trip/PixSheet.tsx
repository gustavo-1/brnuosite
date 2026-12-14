import { Check, Copy } from 'lucide-react';
import { useMemo } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toasts';
import { deleteExpense, saveExpense } from '../../data/api';
import { useUser } from '../../data/hooks';
import { todayISO } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { PIX_KEY_LABELS, buildPixPayload, parsePixKey } from '../../lib/pix';
import { copyText } from '../../lib/share';
import type { Transfer } from '../../lib/split';
import { personInfo, type TripContext } from './TripPage';

interface PixSheetProps {
  ctx: TripContext;
  transfer: Transfer;
  onClose: () => void;
}

export function PixSheet({ ctx, transfer, onClose }: PixSheetProps) {
  const { trip } = ctx;
  const user = useUser();
  const toast = useToast();
  const recipient = ctx.people.get(transfer.to);
  const from = personInfo(ctx, transfer.from).name;
  const rawKey = recipient?.pix ?? '';
  const key = parsePixKey(rawKey);

  const payload = useMemo(() => {
    if (!key || trip.currency !== 'BRL' || !recipient) return null;
    return buildPixPayload({ key, name: recipient.name, amount: transfer.amount, description: `Racha ${trip.name}` });
  }, [key, trip.currency, trip.name, recipient, transfer.amount]);

  const copy = async (text: string, message: string) => {
    await copyText(text);
    toast.show(message);
  };

  const markPaid = () => {
    const { id, done } = saveExpense(trip.id, user.uid, {
      kind: 'transfer',
      description: 'Pix',
      amount: transfer.amount,
      paidBy: transfer.from,
      splitMode: 'exact',
      split: { [transfer.to]: transfer.amount },
      category: 'transfer',
      date: todayISO(),
    });
    toast.track(done, 'Não foi possível registrar o acerto');
    toast.show('Acerto registrado', {
      action: { label: 'Desfazer', onClick: () => toast.track(deleteExpense(trip.id, id), 'Não foi possível desfazer') },
    });
    onClose();
  };

  return (
    <Sheet
      title={`Pix para ${recipient?.name ?? 'pessoa'}`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-lg" onClick={markPaid}>
          <Check size={20} /> Já paguei, marcar como pago
        </button>
      }
    >
      <div className="stack-lg">
        <div style={{ textAlign: 'center' }}>
          <div className="small muted">
            {from} paga para {recipient?.name}
          </div>
          <div className="tnum" style={{ fontSize: '2.4rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
            {formatMoney(transfer.amount, trip.currency)}
          </div>
        </div>

        {payload && (
          <div className="stack">
            <span className="field-label">Pix copia e cola (já com o valor)</span>
            <div className="code-box">{payload}</div>
            <button type="button" className="btn btn-primary" onClick={() => copy(payload, 'Código Pix copiado!')}>
              <Copy size={18} /> Copiar código Pix
            </button>
            <p className="hint">
              No app do banco, escolha <b>Pix → Pix copia e cola</b> e cole o código. Confira o nome de quem recebe
              antes de confirmar.
            </p>
          </div>
        )}

        <div className="stack">
          <span className="field-label">
            Chave Pix {key ? `(${PIX_KEY_LABELS[key.type]})` : ''}
          </span>
          <div className="code-box">{rawKey}</div>
          <button type="button" className="btn btn-outline" onClick={() => copy(key?.type === 'phone' ? key.value : rawKey.trim(), 'Chave copiada!')}>
            <Copy size={18} /> Copiar chave
          </button>
          {trip.currency !== 'BRL' && (
            <p className="hint">A viagem não está em reais, então o código com valor não é gerado. Use a chave.</p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
