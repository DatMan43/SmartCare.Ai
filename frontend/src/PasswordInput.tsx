import { useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label?: string }

export default function PasswordInput({ label, ...inputProps }: PasswordInputProps) {
  const [visible, setVisible] = useState(false)
  const input = <span className="password-input">
    <input {...inputProps} aria-label={inputProps['aria-label'] ?? label} type={visible ? 'text' : 'password'} />
    <button type="button" className="password-visibility" aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} title={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((current) => !current)}>
      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
    </button>
  </span>
  return label ? <label className="password-field-label">{label}{input}</label> : input
}
