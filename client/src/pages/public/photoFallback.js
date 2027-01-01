import gold from "../../assets/gold-cat.webp";
import silver from "../../assets/silver cat.png";
import diamond from "../../assets/diamond-cat.webp";

// Keep remote editorial photos when available, without replacing catalogue products.
export function editorialPhoto(event,category="Gold"){
  const image=event.currentTarget;
  if(image.dataset.fallback)return;
  image.dataset.fallback="true";
  image.src=category.startsWith("Silver")?silver:category.startsWith("Diamond")?diamond:gold;
}
