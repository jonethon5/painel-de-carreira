import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: string;
  children: (props: {
    id: string;
    'aria-invalid'?: true;
    'aria-describedby'?: string;
  }) => ReactNode;
}

/** Rótulo, dica e erro ligados ao campo por id (acessível a leitores de tela). */
export function FieldShell({ label, error, hint, children }: FieldShellProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {hint && (
        <span className="field-hint" id={hintId}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field-error" id={errorId}>
          {error}
        </span>
      )}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
};

export function TextField({ label, value, onChange, error, hint, ...rest }: InputProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(a11y) => (
        <input
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...a11y}
          {...rest}
        />
      )}
    </FieldShell>
  );
}

interface TextAreaProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  rows?: number;
  maxLength?: number;
}

export function TextAreaField({
  label,
  value,
  onChange,
  error,
  hint,
  rows,
  maxLength,
}: TextAreaProps) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(a11y) => (
        <textarea
          className="input"
          value={value}
          rows={rows ?? 4}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
          {...a11y}
        />
      )}
    </FieldShell>
  );
}

type SelectProps<T extends string> = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> & {
  label: string;
  value: T | '';
  onChange: (value: T) => void;
  options: readonly T[];
  labels: Record<T, string>;
  placeholder?: string;
  error?: string;
  hint?: string;
};

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  labels,
  placeholder,
  error,
  hint,
  ...rest
}: SelectProps<T>) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {(a11y) => (
        <select
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          {...a11y}
          {...rest}
        >
          {placeholder !== undefined && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option} value={option}>
              {labels[option]}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
