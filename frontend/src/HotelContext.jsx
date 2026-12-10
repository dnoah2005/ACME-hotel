import { createContext, useContext, useState } from "react";
export const HotelContext = createContext(null);
export const useHotel = () => useContext(HotelContext);
export function Field({ label, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || <input required {...props} />}
    </label>
  );
}
export function ActionForm({
  children,
  onSubmit,
  submit = "Save",
  className = "",
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function handle(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setError("");
    setBusy(true);
    try {
      await onSubmit(values, form);
    } catch (problem) {
      setError(problem.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={handle} className={`action-form ${className}`}>
      {children}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="confirm" disabled={busy}>
        {busy ? "Please wait…" : submit}
      </button>
    </form>
  );
}
export function PageHead({ eyebrow, title, description, children }) {
  return (
    <div className="page-head">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted">{description}</p>
      </div>
      {children}
    </div>
  );
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
