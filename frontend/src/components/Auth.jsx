import { useState } from "react";
import { ActionForm, Field, useHotel } from "../HotelContext";
import { hashPassword } from "../data/hotelData";

export function AccountFields() {
  return (
    <>
      <div className="form-row">
        <Field
          label="Username"
          name="login"
          autoComplete="username"
          minLength={3}
          maxLength={40}
          pattern="[A-Za-z0-9._\-]+"
        />
        <Field
          label="Password (at least 8 characters)"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
        />
      </div>
      <div className="form-row">
        <Field
          label="First name"
          name="firstName"
          autoComplete="given-name"
          maxLength={80}
        />
        <Field
          label="Last name"
          name="lastName"
          autoComplete="family-name"
          maxLength={80}
        />
      </div>
    </>
  );
}
export function Auth() {
  const { run, signIn } = useHotel();
  const [register, setRegister] = useState(false);
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="brand">
          <span className="brand-mark">A</span>
          <span>
            ACME
            <br />
            <b>HOTELS</b>
          </span>
        </div>
        <div>
          <p className="eyebrow">WELCOME TO SEASIDE HOUSE</p>
          <h1>
            A little closer
            <br /> to the ocean.
          </h1>
          <p>
            Your next stay starts here.
          </p>
        </div>
        <small>Ocean & pool views · Single king & double queen rooms</small>
      </section>
      <section className="auth-card">
        <p className="eyebrow">ACME HOTEL</p>
        <h2>{register ? "Create your account" : "Welcome back"}</h2>
        <p className="muted">
          {register
            ? "Register once, then book and manage your stays."
            : "Sign in to your customer, employee, or administrator account."}
        </p>
        <p className="demo-banner">
          Browser demo. Use fictitious details only. No real payments are
          processed.
        </p>
        {register ? (
          <ActionForm
            key="register"
            submit="Create account"
            onSubmit={async (values, form) => {
              const card = values.card.replace(/[ -]/g, "");
              if (!/^\d{13,19}$/.test(card))
                throw new Error("Card number must contain 13–19 digits.");
              if (!/^\d{3,4}$/.test(values.crc))
                throw new Error(
                  "CRC/security code must contain 3 or 4 digits.",
                );
              const credential = await hashPassword(values.password);
              await run("register", {
                login: values.login,
                firstName: values.firstName,
                lastName: values.lastName,
                email: values.email,
                address: values.address,
                expiry: values.expiry,
                cardLast4: card.slice(-4),
                credential,
                password: values.password,
                card,
                crc: values.crc,
              });
              form.reset();
              setRegister(false);
            }}
          >
            <AccountFields />
            <Field
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
            />
            <Field
              label="Postal address"
              name="address"
              autoComplete="street-address"
              maxLength={300}
            />
            <Field
              label="Demo credit card number"
              name="card"
              inputMode="numeric"
              autoComplete="off"
              placeholder="4111 1111 1111 1111"
              maxLength={23}
            />
            <div className="form-row">
              <Field
                label="Expiration Date (YYYY-MM)"
                name="expiry"
                type="month"
                autoComplete="off"
              />
              <Field
                label="CRC / security code"
                name="crc"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                minLength={3}
                maxLength={4}
                pattern="[0-9]{3,4}"
              />
            </div>
            <p className="muted">
              Only the last four card digits and expiration are saved. The card
              number and security code are discarded.
            </p>
          </ActionForm>
        ) : (
          <ActionForm
            key="login"
            submit="Sign in"
            onSubmit={(values) => signIn(values.login, values.password)}
          >
            <Field label="Login" name="login" autoComplete="username" />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
            />
            <p className="login-hint">
              Initial administrator: <b>admin</b> / <b>admin</b>. Employee
              accounts are created by the administrator.
            </p>
          </ActionForm>
        )}
        <button className="text-link" onClick={() => setRegister(!register)}>
          {register
            ? "Already registered? Sign in"
            : "New here? Create new user"}
        </button>
      </section>
    </main>
  );
}
