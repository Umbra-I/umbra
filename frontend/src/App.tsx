import { BrowserRouter, Routes, Route, NavLink } from "react-router-dom";
import { Dashboard } from "./pages/Dashboard";
import { Shield }    from "./pages/Shield";
import { Transfer }  from "./pages/Transfer";
import { Unshield }  from "./pages/Unshield";
import { WalletButton } from "./components/WalletButton";
import { Logo } from "./components/Logo";
import "./styles/global.css";

export default function App() {
  return (
    <BrowserRouter>
      <div className="app">
        <nav className="navbar">
          <NavLink to="/" style={{ textDecoration: "none" }}>
            <Logo size={34} wordmark />
          </NavLink>

          <div className="nav-links">
            <NavLink to="/" end>Dashboard</NavLink>
            <NavLink to="/shield">Shield</NavLink>
            <NavLink to="/transfer">Transfer</NavLink>
            <NavLink to="/unshield">Unshield</NavLink>
          </div>

          <WalletButton />
        </nav>

        <main className="main-content">
          <Routes>
            <Route path="/"         element={<Dashboard />} />
            <Route path="/shield"   element={<Shield />}    />
            <Route path="/transfer" element={<Transfer />}  />
            <Route path="/unshield" element={<Unshield />}  />
          </Routes>
        </main>

        <footer className="footer">
          Umbra — Zero-Knowledge Private Payments on Stellar &nbsp;·&nbsp; Powered by Circom &amp; Soroban
        </footer>
      </div>
    </BrowserRouter>
  );
}
