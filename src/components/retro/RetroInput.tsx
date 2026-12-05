import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const RetroInput: React.FC<InputProps> = ({
  label,
  id,
  className = '',
  ...props
}) => {
  const inputId = id ?? (label ? `in-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div>
      {label && (
        <label className="retro-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <input id={inputId} className={`retro-input ${className}`} {...props} />
    </div>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export const RetroSelect: React.FC<SelectProps> = ({
  label,
  id,
  className = '',
  children,
  ...props
}) => {
  const selectId = id ?? (label ? `sel-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div>
      {label && (
        <label className="retro-label" htmlFor={selectId}>
          {label}
        </label>
      )}
      <select id={selectId} className={`retro-select ${className}`} {...props}>
        {children}
      </select>
    </div>
  );
};

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

export const RetroTextarea: React.FC<TextareaProps> = ({
  label,
  id,
  className = '',
  ...props
}) => {
  const areaId = id ?? (label ? `ta-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div>
      {label && (
        <label className="retro-label" htmlFor={areaId}>
          {label}
        </label>
      )}
      <textarea id={areaId} className={`retro-textarea ${className}`} {...props} />
    </div>
  );
};
