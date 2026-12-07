import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Container } from "react-bootstrap";
import { useAuth } from "../app/AuthContext";
import "./auth.css";

const Register = () => {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();
  const handleSubmit = async (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    if (data.get("password") !== data.get("confirmPassword")) { setError("Those passwords do not match. Please try again."); return; }
    setBusy(true); setError("");
    try { await register({ firstName: data.get("firstName"), lastName: data.get("lastName"), company: data.get("company"), email: data.get("email"), phone: data.get("phone"), password: data.get("password") }); navigate("/account"); }
    catch (submitError) { setError(submitError.message); }
    finally { setBusy(false); }
  };
  return <main className="auth-page"><Container className="auth-layout register-layout">
    <aside className="auth-story"><span className="auth-kicker">BUILT FOR YOUR NEXT BIG IDEA</span><h1>Let's make something together.</h1><p>Create an account to browse apparel, save your cart, and track orders.</p><div className="auth-story-note"><strong>One account. More possibilities.</strong><span>Your cart and order history stay with your account.</span></div></aside>
    <section className="auth-card" aria-labelledby="register-title"><span className="auth-kicker">GET STARTED</span><h2 id="register-title">Create your account</h2><p className="auth-subtitle">Tell us a little about yourself.</p>
      <form onSubmit={handleSubmit}>
        <div className="auth-form-grid"><div><label htmlFor="first-name">First name</label><input id="first-name" name="firstName" autoComplete="given-name" placeholder="First name" required /></div><div><label htmlFor="last-name">Last name</label><input id="last-name" name="lastName" autoComplete="family-name" placeholder="Last name" required /></div></div>
        <label htmlFor="register-company">Company name</label><input id="register-company" name="company" autoComplete="organization" placeholder="Your business" />
        <label htmlFor="register-email">Email address</label><input id="register-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
        <label htmlFor="register-phone">Phone (optional)</label><input id="register-phone" name="phone" type="tel" autoComplete="tel" placeholder="Phone number" />
        <div className="auth-form-grid"><div><label htmlFor="register-password">Password</label><input id="register-password" name="password" type="password" autoComplete="new-password" minLength="8" placeholder="8+ characters" required /></div><div><label htmlFor="confirm-password">Confirm password</label><input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" minLength="8" placeholder="Repeat password" required /></div></div>
        {error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy ? "Creating account..." : "Create account"}<span aria-hidden="true">→</span></button>
      </form>
      <p className="auth-legal">By continuing, you agree to our <Link to="/terms">Terms of Use</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>
      <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
    </section>
  </Container></main>;
};
export default Register;
