import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

export function Field({
  label,
  children,
  id,
}: {
  label: ReactNode;
  children: (id: string) => ReactNode;
  id?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className="field">
      <label htmlFor={fid}>{label}</label>
      {children(fid)}
    </div>
  );
}

export function TextInput({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return <Field label={label}>{(id) => <input id={id} className="input" {...props} />}</Field>;
}

export function NumberInput({
  label,
  value,
  onValue,
  step = 0.5,
  min,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  label: ReactNode;
  value: string;
  onValue: (v: string) => void;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          className="input"
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          value={value}
          onChange={(e) => onValue(e.target.value)}
          {...props}
        />
      )}
    </Field>
  );
}

export interface Opzione {
  value: string;
  label: string;
}

export function Select({
  label,
  opzioni,
  vuota,
  value,
  onValue,
  ...props
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
  label: ReactNode;
  opzioni: Opzione[];
  vuota?: string;
  value: string;
  onValue: (v: string) => void;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} className="select" value={value} onChange={(e) => onValue(e.target.value)} {...props}>
          {vuota !== undefined && <option value="">{vuota}</option>}
          {opzioni.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
