"use client";

/** The one on/off switch used across the app. Styles live under `.ui-switch` in globals.css. */
export default function Switch({ label, checked, onChange, disabled }: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="ui-switch" data-state={checked ? "on" : "off"}>
      <span aria-hidden="true" className="ui-switch-thumb" />
    </button>
  );
}
