import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Sheet } from '../../components/Sheet';
import { useToast } from '../../components/Toasts';
import { newParticipant, removeParticipant, saveParticipant } from '../../data/api';
import type { Participant } from '../../data/model';
import { PIX_KEY_LABELS, parsePixKey } from '../../lib/pix';
import type { TripContext } from './TripPage';

interface ParticipantSheetProps {
  ctx: TripContext;
  participant?: Participant;
  onClose: () => void;
  setMe: (id: string | null) => void;
}

export function ParticipantSheet({ ctx, participant, onClose, setMe }: ParticipantSheetProps) {
  const { trip, expenses, me } = ctx;
  const toast = useToast();
  const [name, setName] = useState(participant?.name ?? '');
  const [pix, setPix] = useState(participant?.pix ?? '');
  const [isMe, setIsMe] = useState(!!participant && participant.id === me);
  const [submitted, setSubmitted] = useState(false);

  const cleanName = name.trim().slice(0, 40);
  const duplicate = trip.participants.some(
    (p) => p.id !== participant?.id && p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  const pixKey = pix.trim() ? parsePixKey(pix) : null;
  const pixInvalid = pix.trim().length > 0 && !pixKey;

  const usage = participant
    ? expenses.filter((e) => e.paidBy === participant.id || participant.id in e.split).length
    : 0;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!cleanName || duplicate || pixInvalid) return;
    const base = participant ?? newParticipant(cleanName);
    const updated: Participant = { ...base, name: cleanName, pix: pix.trim().slice(0, 100) || undefined };
    toast.track(saveParticipant(trip.id, updated), 'Não foi possível salvar');
    if (isMe) setMe(updated.id);
    else if (participant?.id === me) setMe(null);
    onClose();
  };

  const remove = () => {
    if (!participant) return;
    if (usage > 0) {
      toast.show(`${participant.name} aparece em ${usage} ${usage === 1 ? 'gasto' : 'gastos'}. Tire a pessoa deles antes de remover.`, {
        tone: 'error',
      });
      return;
    }
    if (trip.participants.length <= 1) {
      toast.show('A viagem precisa ter pelo menos uma pessoa.', { tone: 'error' });
      return;
    }
    toast.track(removeParticipant(trip.id, participant.id), 'Não foi possível remover');
    toast.show(`${participant.name} saiu da viagem`, {
      action: { label: 'Desfazer', onClick: () => toast.track(saveParticipant(trip.id, participant), 'Não foi possível desfazer') },
    });
    onClose();
  };

  return (
    <Sheet
      title={participant ? 'Editar pessoa' : 'Nova pessoa'}
      onClose={onClose}
      headerAction={
        participant ? (
          <button type="button" className="icon-btn" onClick={remove} aria-label="Remover pessoa" style={{ color: 'var(--neg)' }}>
            <Trash2 size={20} />
          </button>
        ) : undefined
      }
      footer={
        <button type="submit" form="participant-form" className="btn btn-primary btn-lg">
          Salvar
        </button>
      }
    >
      <form id="participant-form" className="stack-lg" onSubmit={submit}>
        <label className="field">
          <span>Nome</span>
          <input
            className="input"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={(submitted && (!cleanName || duplicate)) || undefined}
            data-autofocus={!participant || undefined}
          />
          {submitted && !cleanName && <span className="error-text">Digite um nome.</span>}
          {duplicate && <span className="error-text">Já existe alguém com esse nome.</span>}
        </label>

        <label className="field">
          <span>
            Chave Pix <span className="faint">(opcional)</span>
          </span>
          <input
            className="input"
            placeholder="CPF, celular, e-mail ou chave aleatória"
            maxLength={100}
            value={pix}
            onChange={(e) => setPix(e.target.value)}
            aria-invalid={pixInvalid || undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {pixKey ? (
            <span className="hint" style={{ color: 'var(--pos)' }}>Reconhecida como {PIX_KEY_LABELS[pixKey.type]} ✓</span>
          ) : pixInvalid ? (
            <span className="error-text">Não reconheci essa chave. Para celular, use o formato (11) 98765-4321.</span>
          ) : (
            <span className="hint">Com a chave, o Racha gera o Pix copia e cola na hora do acerto.</span>
          )}
        </label>

        <label className="row-between" style={{ justifyContent: 'flex-start', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={isMe}
            onChange={(e) => setIsMe(e.target.checked)}
            style={{ width: 22, height: 22, accentColor: 'var(--primary)' }}
          />
          <span>Essa pessoa sou eu (neste aparelho)</span>
        </label>

        {participant && usage > 0 && (
          <p className="hint">
            Participa de {usage} {usage === 1 ? 'gasto' : 'gastos'}.
          </p>
        )}
      </form>
    </Sheet>
  );
}
