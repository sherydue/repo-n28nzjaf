import { useEffect, useMemo, useState } from 'react';
import Button from './Button';
import { clamp, formatCoins } from '../lib/format';

const presets = [0.5, 2, 'max'];

export default function BetInput({ value, onChange, min = 10, balance = 0, label = 'Ставка', disabled = false }) {
  const [draft, setDraft] = useState(value ?? min);

  useEffect(() => {
    setDraft(value ?? min);
  }, [value, min]);

  const safeValue = useMemo(() => {
    const max = Math.max(balance, min);
    return clamp(Number(draft) || min, min, max);
  }, [draft, balance, min]);

  const commit = (next) => {
    const max = Math.max(balance, min);
    const normalized = next === 'max' ? max : Math.max(min, Math.min(max, Math.round(next)));
    setDraft(normalized);
    onChange?.(normalized);
  };

  return (
    <div className="bet-input">
      <div className="field-label-row">
        <label>{label}</label>
        <span className="muted">Мин. {formatCoins(min)} монет</span>
      </div>
      <div className="bet-input__row">
        <input
          type="number"
          value={safeValue}
          min={min}
          max={balance}
          disabled={disabled}
          onChange={(event) => {
            const next = Number(event.target.value);
            setDraft(next);
            onChange?.(next);
          }}
        />
        <div className="bet-presets">
          {presets.map((preset) => {
            const amount = preset === 'max' ? 'max' : Math.max(min, Math.round((balance || min) * preset));
            return (
              <Button key={String(preset)} variant="ghost" type="button" onClick={() => commit(amount)} disabled={disabled}>
                {preset === 'max' ? 'MAX' : preset === 0.5 ? '½' : '×2'}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
