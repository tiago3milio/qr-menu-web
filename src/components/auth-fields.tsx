"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  aside?: ReactNode;
};

export function PasswordField({ label, aside, id, ...props }: PasswordFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <div className="auth-label-row">
        <label htmlFor={fieldId}>{label}</label>
        {aside}
      </div>
      <div className="auth-control">
        <input id={fieldId} className="auth-input" placeholder="••••••••••" type={visible ? "text" : "password"} {...props} />
        <button
          type="button"
          className="auth-eye"
          aria-label={visible ? "Ocultar palavra-passe" : "Mostrar palavra-passe"}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        </button>
      </div>
    </div>
  );
}

export function PasswordRules({ password }: { password: string }) {
  const longEnough = password.length >= 10;
  const mixed = /[A-Za-z]/.test(password) && /\d/.test(password);

  return (
    <ul className="auth-rules" aria-label="Requisitos da palavra-passe">
      <li data-met={longEnough ? "true" : "false"}>Pelo menos 10 caracteres</li>
      <li data-met={mixed ? "true" : "false"}>Pelo menos 1 letra e 1 número</li>
    </ul>
  );
}
