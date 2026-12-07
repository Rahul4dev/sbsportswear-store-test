import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Container } from "react-bootstrap";
import { useAuth } from "../app/AuthContext";
import "./auth.css";

const SignIn = () => {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const handleSubmit = async (event) => {
    event.preventDefault(); setError(""); setBusy(true);
    const data = new FormData(event.currentTarget);
    try { const user = await login({ email: data.get("email"), password: data.get("password") }); navigate(user.role === "admin" ? "/admin" : "/", { replace: true }); }
    catch (submitError) { setError(submitError.message); }
    finally { setBusy(false); }
  };
  return <main className="auth-page"><Container className="auth-layout">
    <aside className="auth-story"><span className="auth-kicker">YOUR BUSINESS, MOVING FORWARD</span><h1>Good to have you back.</h1><p>Sign in to find your favorites, manage orders, and get back to making something great.</p><div className="auth-story-note"><strong>Made for makers.</strong><span>Everything you need for the next idea is right here.</span></div></aside>
    <section className="auth-card" aria-labelledby="signin-title"><span className="auth-kicker">WELCOME BACK</span><h2 id="signin-title">Sign in to your account</h2><p className="auth-subtitle">Enter your details to continue.</p>
      <form onSubmit={handleSubmit}><label htmlFor="signin-email">Email address</label><input id="signin-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required /><div className="auth-label-row"><label htmlFor="signin-password">Password</label></div><input id="signin-password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required />{error && <p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}<span aria-hidden="true">→</span></button></form>
      <p className="auth-switch">New to S.B. Sportswear? <Link to="/register">Create an account</Link></p>
    </section>
  </Container></main>;
};
export default SignIn;
