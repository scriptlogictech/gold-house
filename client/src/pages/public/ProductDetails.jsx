
import { useEffect,useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Heart,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import "./ProductDetails.css";
import "./Wishlist.css";
import {getPublicProductBySlug} from "../../services/productService";
import useWishlist from "../../hooks/useWishlist";

export default function ProductDetails() {
  const { id } = useParams();
  const [product,setProduct]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const {toggle,isSaved}=useWishlist();
  const [activeImage,setActiveImage]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setProduct(null);setActiveImage(0);
    getPublicProductBySlug(id).then(result=>{
      if(active)setProduct(result.data);
    }).catch(e=>{if(active && e.response?.status!==404)setError("Unable to load the design. Please try again.");})
    .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[id]);


  if(loading) return <main className="pd-page"><section className="pd-not-found"><p role="status">Loading design…</p></section></main>;
  if (!product) {
    return (
      <main className="pd-page">
        <section className="pd-not-found">
          <Sparkles size={30} />
          <span className="pd-eyebrow">GOLD HOUSE DSS</span>
          <h1>{error || "Design not found."}</h1>
          <p>
            This design may have moved, or the link may be incorrect.
            Explore our collections to find another style.
          </p>
          <Link to="/collections" className="pd-primary-button">
            Browse collections <ArrowRight size={17} />
          </Link>
        </section>
      </main>
    );
  }

  const images = product.images?.length ? product.images : ["/images/GH_logo_transparentx.png"];
  const selectedImage = images[activeImage] || images[0];

  const enquiryMessage = encodeURIComponent(
    `Hello Gold House DSS, I would like to enquire about "${product.name}" (${product.category}). Please share the available details and price.`
  );

  const whatsappNumber = "919708764000";

  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${enquiryMessage}`
    : null;

  return (
    <main className="pd-page">
      <header className="pd-header">
        <Link to="/collections" className="pd-back-link">
          <ArrowLeft size={16} />
          Back to collections
        </Link>

        <Link to="/" className="pd-brand">
          GOLD HOUSE DSS
        </Link>

        <span className="pd-header-note">DALSINGHSARAI</span>
      </header>

      <nav className="pd-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/collections">Collections</Link>
        <span>/</span>
        <span>{product.name}</span>
      </nav>

      <section className="pd-product-layout">
        <div className="pd-gallery">
          <div className="pd-main-image">
            <img src={selectedImage} alt={product.name} />

            <span className="pd-image-label">
              {product.brand || "GOLD HOUSE DSS"}
            </span>
          </div>

          <div className="pd-thumbnails" aria-label="Product images">
            {images.map((image, index) => (
              <button
                type="button"
                key={`${product.id}-${index}`}
                className={
                  activeImage === index
                    ? "pd-thumbnail active"
                    : "pd-thumbnail"
                }
                onClick={() => setActiveImage(index)}
                aria-label={`View image ${index + 1}`}
                aria-pressed={activeImage === index}
              >
                <img src={image} alt="" loading="lazy" />
              </button>
            ))}
          </div>

          <p className="pd-image-disclaimer">
            {product.images?.length ? "Confirm availability with our showroom." : "Product photographs are not available."}
          </p>
        </div>

        <div className="pd-product-info">
          <div className="pd-product-category">
            <span />
            {product.category.toUpperCase()}
          </div>

          {product.brand && (
            <span className="pd-brand-badge">
              In association with {product.brand}
            </span>
          )}

          <h1>{product.name}</h1>

          <p className="pd-product-description">
            {product.description}
          </p>

          <div className="pd-info-divider" />

          <div className="pd-detail-row">
            <Sparkles size={18} />
            <div>
              <strong>Design details</strong>
              <p>
                {[product.metal,product.purity].filter(Boolean).join(" · ") || "Contact our showroom to confirm material and purity."}
              </p>
            </div>
          </div>

          <div className="pd-detail-row">
            <ShieldCheck size={18} />
            <div>
              <strong>Product information</strong>
              <p>
                {[product.grossWeight!=null ? "Gross weight: "+product.grossWeight+" g":null,product.netWeight!=null ? "Net weight: "+product.netWeight+" g":null].filter(Boolean).join(" · ") || "Ask the showroom for weight and pricing."}
              </p>
            </div>
          </div>

          <div className="pd-info-divider" />

          <p className="pd-product-note">Enquire for current pricing and availability.</p>
          <button type="button" className="wishlist-save" aria-pressed={isSaved(product.slug)} onClick={()=>toggle(product)}><Heart size={17}/>{isSaved(product.slug)?"Saved to wishlist":"Save to wishlist"}</button>
          <Link to="/wishlist" className="pd-text-link">View wishlist</Link>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="pd-primary-button"
            >
              <MessageCircle size={18} />
              Enquire on WhatsApp
              <ArrowUpRight size={17} />
            </a>
          ) : (
            <Link to="/contact" className="pd-primary-button">
              Enquire about this design
              <ArrowUpRight size={17} />
            </Link>
          )}

          <Link to="/collections" className="pd-secondary-button">
            <ArrowLeft size={15} />
            Continue browsing
          </Link>

          <div className="pd-assurance">
            <Check size={15} />
            <span>No online checkout — enquire directly with the showroom.</span>
          </div>
        </div>
      </section>

      <section className="pd-bottom-banner">
        <span className="pd-eyebrow">A LITTLE HELP GOES A LONG WAY</span>
        <h2>
          Let’s find something <em>you love.</em>
        </h2>
        <p>
          Our team can help answer your questions about designs and
          showroom availability.
        </p>
        <Link to="/contact" className="pd-text-link">
          Contact Gold House DSS <ArrowRight size={16} />
        </Link>
      </section>

      <footer className="pd-footer">
        <Link to="/" className="pd-brand">
          GOLD HOUSE DSS
        </Link>
        <span>Jewellery for the moments that matter.</span>
        <Link to="/collections">Explore collections</Link>
      </footer>
    </main>
  );
}
