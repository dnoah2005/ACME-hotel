import { ActionForm, Field, useHotel } from "../HotelContext";
import { preparePasswordChange } from "../data/hotelData";

export function PasswordForm() {
  const { user, run } = useHotel();
  return <ActionForm submit="Update password" onSubmit={async (values, form) => {
    const credential = await preparePasswordChange(user, values);
    await run("password", { credential, current: values.current, password: values.password });
    form.reset();
  }}>
    <Field label="Current password" name="current" type="password" autoComplete="current-password" />
    <Field label="New password (at least 8 characters)" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} />
    <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} />
  </ActionForm>;
}

export function FirstLoginPasswordChange() {
  const { user, signOut, apiSession } = useHotel();
  return <main className="startup">
    <section className="panel form-panel settings-panel" aria-labelledby="first-password-title">
      <p className="eyebrow">ADMINISTRATOR ACCOUNT</p>
      <h1 id="first-password-title">Change your password to continue</h1>
      <p className="muted">Welcome, {user.firstName}. Before using the administrator dashboard, replace your starter password with a new password of at least 8 characters.</p>
      <PasswordForm />
      <p className="muted">{apiSession ? "Your new password is saved to your account and will be required the next time you sign in." : "Your new password is saved in this browser and will be required the next time you sign in."}</p>
      <button className="text-link" onClick={signOut}>Sign out</button>
    </section>
  </main>;
}
