import {Link,NavLink,useLocation} from "react-router-dom";
import {ArrowUpRight} from "lucide-react";
import "./Home.css";
import "./PublicMotion.css";

export default function PublicNav({children}){
  const {pathname}=useLocation();
  const home=pathname==="/";
  return <header className="ed-header gh-public-nav">
    <Link to="/" className="ed-logo-lockup" aria-label="Gold House homepage">
      <img src="/images/GH_logo_transparentx.png" alt="Gold House DSS" className="ed-logo"/>
    </Link>
    <nav aria-label="Main navigation" className="ed-nav">
      <NavLink end to="/">Home</NavLink>
      <NavLink to="/collections">Collections</NavLink>
      {home&&<a href="#edit">The Edit</a>}
      <NavLink to="/about">About Us</NavLink>
      <NavLink to="/contact">Contact Us</NavLink>
      <NavLink to="/wishlist">Wishlist</NavLink>
      <NavLink to="/customer/register">Register</NavLink>
    </nav>
    <div className="ed-header-actions">
      {children}
      <Link to="/login" className="ed-header-cta">Login <ArrowUpRight size={16}/></Link>
    </div>
  </header>;
}
