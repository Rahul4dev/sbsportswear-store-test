import shirtStack from "../Images/image2.png";
import shirtColors from "../Images/image5.png";
import linenModel from "../Images/images.jpg";
import knitModel from "../Images/images4.jpg";

const apparelColorNames = { "#f4f0e8": "Natural", "#101010": "Black", "#b8c2d0": "Blue gray", "#b52332": "Red", "#1d3151": "Navy", "#dbe9f5": "Light blue", "#ded8d0": "Stone", "#a82632": "Red", "#e7e2d6": "Natural", "#d8e0e8": "Light blue", "#243b51": "Navy", "#152c41": "Navy", "#55514b": "Charcoal", "#d0c7b9": "Oatmeal", "#16191c": "Black", "#31465a": "Blue", "#6b6d64": "Olive", "#151515": "Black", "#a92731": "Red", "#334a40": "Forest green", "#c4b9a9": "Taupe", "#202b38": "Navy", "#171717": "Black", "#9f2433": "Burgundy", "#4d3d2e": "Brown", "#1d252d": "Charcoal", "#9db4c6": "Light blue", "#344d68": "Denim blue", "#bd1524": "Red", "#f0f0ec": "White", "#1a3551": "Navy", "#70543c": "Brown", "#353b35": "Olive", "#233c59": "Navy", "#315a4b": "Forest green", "#a42532": "Burgundy", "#c52835": "Red", "#90969a": "Gray" };
export const getColorName = (color) => apparelColorNames[color] || color;

// Static artwork for the homepage slider. Product data comes only from the API (/api/products).
export const SliderData = [
  { id: 1, title: "Find your next favorite", desc: "A soft, reliable cotton tee with a classic crew neck and an easy unisex fit.", cover: shirtStack },
  { id: 2, title: "Find your next favorite", desc: "A lightweight jersey T-shirt made for daily comfort, team orders, and custom printing.", cover: shirtColors },
  { id: 3, title: "Find your next favorite", desc: "A breathable linen blend button-down with a relaxed, polished look.", cover: linenModel },
  { id: 4, title: "Find your next favorite", desc: "A warm textured layer with a refined silhouette for cool-weather styling.", cover: knitModel },
];
export const serviceData = [
  { icon: <ion-icon name="car"></ion-icon>, title: "Free Shipping", subtitle: "On qualifying orders.", bg: "#fdefe6" },
  { icon: <ion-icon name="card"></ion-icon>, title: "Safe Payment", subtitle: "Secure checkout, every time.", bg: "#ceebe9" },
  { icon: <ion-icon name="shield-half-outline"></ion-icon>, title: "Quality Picks", subtitle: "Everyday styles you can trust.", bg: "#e2f2b2" },
  { icon: <ion-icon name="headset"></ion-icon>, title: "Helpful Support", subtitle: "We're here to help.", bg: "#d6e5fb" },
];
