import { useEffect, useState, type ButtonHTMLAttributes } from 'react';

type Variante = 'primary' | 'default' | 'danger' | 'ghost';

export function Button({
  variante = 'default',
  piccolo,
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; piccolo?: boolean }) {
  const cls = ['btn', variante !== 'default' && `btn-${variante}`, piccolo && 'btn-sm', className]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={cls} {...props} />;
}

/** Pulsante con conferma in due tempi: il primo clic chiede conferma, il secondo esegue. */
export function ConfirmButton({
  children,
  conferma = 'Conferma',
  onConfirm,
  disabled,
  piccolo,
}: {
  children: React.ReactNode;
  conferma?: string;
  onConfirm: () => void;
  disabled?: boolean;
  piccolo?: boolean;
}) {
  const [armato, setArmato] = useState(false);
  useEffect(() => {
    if (!armato) return;
    const t = window.setTimeout(() => setArmato(false), 4000);
    return () => window.clearTimeout(t);
  }, [armato]);
  return (
    <Button
      variante="danger"
      piccolo={piccolo}
      className={armato ? 'confirm' : ''}
      disabled={disabled}
      onClick={() => {
        if (armato) {
          setArmato(false);
          onConfirm();
        } else setArmato(true);
      }}
    >
      {armato ? conferma : children}
    </Button>
  );
}
