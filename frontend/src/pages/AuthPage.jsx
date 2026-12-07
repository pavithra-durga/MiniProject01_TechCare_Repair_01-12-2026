import { useState } from "react";
import Icon from "../components/Icon.jsx";
import { devicePhotos } from "../components/DeviceThumbnail.jsx";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const screenCopy = {
  login: {
    title: "Welcome back",
    description: "Sign in to continue to your repair workspace.",
    button: "Sign in",
    loading: "Signing in…",
  },
  register: {
    title: "Create your account",
    description: "Set up access for your service centre.",
    button: "Create account",
    loading: "Creating account…",
  },
  "forgot-password": {
    title: "Reset your password",
    description: "Enter your email to request a password reset.",
    button: "Send reset link",
    loading: "Sending request…",
  },
  "update-password": {
    title: "Choose a new password",
    description: "Create a new password for your TechCare account.",
    button: "Update password",
    loading: "Updating password…",
  },
  "verify-email": {
    title: "Verify your email",
    description: "Confirm your email address to activate workspace access.",
    button: "Resend verification email",
    loading: "Sending verification…",
  },
  "access-pending": {
    title: "Workspace access pending",
    description: "Your account needs approval from a workspace administrator.",
    button: "Sign out",
    loading: "Signing out…",
  },
};

function getErrorMessage(error) {
  if (error?.code === "invalid_credentials") return "The email or password is incorrect. Try again or reset your password.";
  return error instanceof Error && error.message
    ? error.message
    : "The request could not be completed. Please try again.";
}

export default function AuthPage({
  screen = "login",
  onNavigate,
  onSignIn,
  onRegister,
  onRequestPasswordReset,
  onUpdatePassword,
  onResendVerification,
  onPasswordUpdated,
  onSignOut,
  configurationError = "",
  initialEmail = "",
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const copy = screenCopy[screen] || screenCopy.login;

  function navigateTo(nextScreen) {
    setErrors({});
    setFormError("");
    setSuccessMessage("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    onNavigate?.(nextScreen);
  }

  function validateForm() {
    const nextErrors = {};
    const normalizedEmail = email.trim();
    const needsEmail = !["update-password", "access-pending"].includes(screen);

    if (needsEmail && !normalizedEmail) {
      nextErrors.email = "Enter your email address.";
    } else if (needsEmail && !emailPattern.test(normalizedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (screen === "register") {
      if (!name.trim()) {
        nextErrors.name = "Enter your full name.";
      }
      if (!password) {
        nextErrors.password = "Create a password.";
      } else if (password.length < 8) {
        nextErrors.password = "Use at least 8 characters.";
      }
      if (!confirmPassword) {
        nextErrors.confirmPassword = "Confirm your password.";
      } else if (password !== confirmPassword) {
        nextErrors.confirmPassword = "The passwords do not match.";
      }
    } else if (screen === "login") {
      if (!password) nextErrors.password = "Enter your password.";
    } else if (screen === "update-password") {
      if (!password) {
        nextErrors.password = "Enter a new password.";
      } else if (password.length < 8) {
        nextErrors.password = "Use at least 8 characters.";
      }
      if (!confirmPassword) {
        nextErrors.confirmPassword = "Confirm your new password.";
      } else if (password !== confirmPassword) {
        nextErrors.confirmPassword = "The passwords do not match.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");

    if (!validateForm()) return;

    const handlers = {
      login: onSignIn,
      register: onRegister,
      "forgot-password": onRequestPasswordReset,
      "update-password": onUpdatePassword,
      "verify-email": onResendVerification,
    };
    const submitHandler = handlers[screen];

    if (!submitHandler) {
      const messages = {
        login: "Sign-in is not connected yet. No credentials were sent.",
        register: "Registration is not connected yet. No account was created.",
        "forgot-password":
          "Password reset is not connected yet. No email was sent.",
        "update-password":
          "Password reset is not connected yet. No password was changed.",
        "verify-email":
          "Email verification is not connected yet. No email was sent.",
      };
      setFormError(configurationError || messages[screen] || messages.login);
      return;
    }

    const payload =
      screen === "login"
        ? { email: email.trim(), password, rememberMe }
        : screen === "register"
          ? { name: name.trim(), email: email.trim(), password }
          : screen === "update-password"
            ? { password }
            : { email: email.trim() };

    let passwordUpdated = false;
    setLoading(true);
    try {
      const result = await submitHandler(payload);
      if (result?.error) throw result.error;
      setSuccessMessage(
        result?.message ||
          (screen === "forgot-password"
            ? "If an account exists for that address, a reset email will be sent."
            : screen === "verify-email"
              ? "Verification email request submitted."
              : screen === "update-password"
                ? "Password updated."
                : "Request completed."),
      );
      if (result?.nextScreen) {
        setPassword("");
        setConfirmPassword("");
        onNavigate?.(result.nextScreen);
      }
      passwordUpdated = screen === "update-password";
    } catch (requestError) {
      setFormError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
    if (passwordUpdated) onPasswordUpdated?.();
  }

  return (
    <main className="auth-page">
      <section className="auth-showcase" aria-label="TechCare introduction">
        <div className="auth-brand">
          <span className="auth-brand-mark">
            <Icon name="repair" size={23} strokeWidth={2} />
          </span>
          <span>
            <strong>techcare</strong>
            <small>REPAIR WORKSPACE</small>
          </span>
        </div>

        <img className="auth-editorial-photo" src="/images/devices/techcare-engineer.webp" alt="Electronics engineer inspecting a laptop at the service bench" />
        <div className="auth-showcase-copy"><span className="auth-eyebrow">SERVICE OPERATIONS</span>
          <h1>The service desk.</h1><p>Customer intake, bench diagnostics and repair billing in one workspace.</p>
        </div>
        <div className="auth-showcase-footer">
          <span>Built for independent repair teams</span>
          <span className="auth-footer-dot" />
          <span>INR-ready operations</span>
        </div>
      </section>

      <section className="auth-panel" aria-label={`${copy.title} form`}>
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <span className="auth-brand-mark">
              <Icon name="repair" size={21} strokeWidth={2} />
            </span>
            <strong>techcare</strong>
          </div>

          <div className="auth-card-heading">
            <span className="auth-card-eyebrow">
              {screen === "login"
                ? "WORKSPACE ACCESS"
                : screen === "register"
                  ? "GET STARTED"
                  : "ACCOUNT SUPPORT"}
            </span>
            <h2>{copy.title}</h2>
            <p>{copy.description}</p>
          </div>

          {configurationError && (
            <div className="auth-message auth-message-error" role="alert">
              <Icon name="repair" size={17} />
              <span>{configurationError}</span>
            </div>
          )}
          {formError && (
            <div className="auth-message auth-message-error" role="alert">
              <Icon name="repair" size={17} />
              <span>{formError}</span>
            </div>
          )}
          {successMessage && (
            <div className="auth-message auth-message-success" role="status">
              <span className="auth-success-check" aria-hidden="true">
                ✓
              </span>
              <span>{successMessage}</span>
            </div>
          )}

          {screen === "access-pending" ? (
            <div className="auth-access-pending">
              <p>
                Your email is verified, but a workspace administrator must set{" "}
                <code>app_metadata.techcare_role</code> to <code>owner</code> or{" "}
                <code>staff</code> before this account can access shop records.
              </p>
              <button
                className="auth-submit"
                disabled={loading || !onSignOut}
                onClick={async () => {
                  if (!onSignOut) return;
                  setLoading(true);
                  setFormError("");
                  try {
                    await onSignOut();
                  } catch (signOutError) {
                    setFormError(getErrorMessage(signOutError));
                  } finally {
                    setLoading(false);
                  }
                }}
                type="button"
              >
                {loading ? (
                  <>
                    <span className="auth-spinner" aria-hidden="true" />
                    {copy.loading}
                  </>
                ) : (
                  copy.button
                )}
              </button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              {screen === "register" && (
                <label className="auth-field">
                  <span>Full name</span>
                  <input
                    autoComplete="name"
                    aria-invalid={Boolean(errors.name)}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your full name"
                    value={name}
                  />
                  {errors.name && (
                    <small className="auth-field-error">{errors.name}</small>
                  )}
                </label>
              )}

              {!["update-password", "access-pending"].includes(screen) && (
                <label className="auth-field">
                  <span>Email address</span>
                  <input
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@company.com"
                    type="email"
                    value={email}
                  />
                  {errors.email && (
                    <small className="auth-field-error">{errors.email}</small>
                  )}
                </label>
              )}

              {!["forgot-password", "verify-email"].includes(screen) && (
                <label className="auth-field">
                <span>
                  {screen === "update-password" ? "New password" : "Password"}
                </span>
                <span className="auth-password-wrap">
                  <input
                    autoComplete={
                      screen === "login" ? "current-password" : "new-password"
                    }
                    aria-invalid={Boolean(errors.password)}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={
                      screen !== "login"
                        ? "Create a password"
                        : "Enter your password"
                    }
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((current) => !current)}
                    type="button"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
                {errors.password && (
                  <small className="auth-field-error">{errors.password}</small>
                )}
                </label>
              )}

            {["register", "update-password"].includes(screen) && (
              <label className="auth-field">
                <span>Confirm {screen === "update-password" ? "new " : ""}password</span>
                <span className="auth-password-wrap">
                  <input
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.confirmPassword)}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Re-enter your password"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((current) => !current)}
                    type="button"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
                {errors.confirmPassword && (
                  <small className="auth-field-error">
                    {errors.confirmPassword}
                  </small>
                )}
              </label>
            )}

            {screen === "login" && (
              <div className="auth-form-options">
                <label className="auth-remember">
                  <input
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    type="checkbox"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  className="auth-text-link"
                  onClick={() => navigateTo("forgot-password")}
                  type="button"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button className="auth-submit" disabled={loading} type="submit">
              {loading ? (
                <>
                  <span className="auth-spinner" aria-hidden="true" />
                  {copy.loading}
                </>
              ) : (
                copy.button
              )}
            </button>
            </form>
          )}

          {screen === "login" ? (
            <p className="auth-switch">
              New to TechCare?{" "}
              <button
                className="auth-text-link"
                onClick={() => navigateTo("register")}
                type="button"
              >
                Create an account
              </button>
            </p>
          ) : screen !== "access-pending" ? (
            <p className="auth-switch">
              {screen === "register"
                ? "Already have an account?"
                : screen === "update-password"
                  ? "Need to request another reset?"
                  : screen === "verify-email"
                    ? "Already verified your email?"
                    : "Remembered your password?"}{" "}
              <button
                className="auth-text-link"
                onClick={() =>
                  navigateTo(
                    screen === "update-password" ? "forgot-password" : "login",
                  )
                }
                type="button"
              >
                Back to sign in
              </button>
            </p>
          ) : null}

          <p className="auth-setup-note">
            Email verification is required. Workspace access is granted by an
            administrator; credentials are never sent to the TechCare API.
          </p>
        </div>
      </section>
    </main>
  );
}
