import kirtiStambhPhoto from "../assets/locations/kirti-stambh.jpeg.jpeg";
import p_admission_cell_1 from "../assets/locations/admission-cell-1.webp";
import p_admission_cell_2 from "../assets/locations/admission-cell-2.webp";
import p_amravati_block_1 from "../assets/locations/amravati-block-1.webp";
import p_auditorium_1 from "../assets/locations/auditorium-1.webp";
import p_brahmputra_block_1 from "../assets/locations/brahmputra-block-1.webp";
import p_chambal_block_1 from "../assets/locations/chambal-block-1.webp";
import p_cricket_ground_1 from "../assets/locations/cricket-ground-1.webp";
import p_cricket_ground_2 from "../assets/locations/cricket-ground-2.webp";
import p_entrance_gate_1 from "../assets/locations/entrance-gate-1.webp";
import p_entrance_gate_2 from "../assets/locations/entrance-gate-2.webp";
import p_ganga_block_1 from "../assets/locations/ganga-block-1.webp";
import p_godawari_block_1 from "../assets/locations/godawari-block-1.webp";
import p_gomti_hostel_1 from "../assets/locations/gomti-hostel-1.webp";
import p_gomti_hostel_2 from "../assets/locations/gomti-hostel-2.webp";
import p_jain_temple_1 from "../assets/locations/jain-temple-1.webp";
import p_kaveri_block_1 from "../assets/locations/kaveri-block-1.webp";
import p_kirti_stambh_2 from "../assets/locations/kirti-stambh-2.webp";
import p_krishna_block_1 from "../assets/locations/krishna-block-1.webp";
import p_mahanadi_hospital_1 from "../assets/locations/mahanadi-hospital-1.webp";
import p_mahanadi_hospital_2 from "../assets/locations/mahanadi-hospital-2.webp";
import p_narmada_block_1 from "../assets/locations/narmada-block-1.webp";
import p_nbh_sharda_hostel_1 from "../assets/locations/nbh-sharda-hostel-1.webp";
import p_online_education_cell_1 from "../assets/locations/online-education-cell-1.webp";
import p_sabarmati_block_1 from "../assets/locations/sabarmati-block-1.webp";
import p_saraswati_library_1 from "../assets/locations/saraswati-library-1.webp";
import p_shipra_block_1 from "../assets/locations/shipra-block-1.webp";
import p_sindhu_block_2 from "../assets/locations/sindhu-block-2.webp";
import p_sindhu_cafeteria_1 from "../assets/locations/sindhu-cafeteria-1.webp";
import p_sports_ground_1 from "../assets/locations/sports-ground-1.webp";
import p_sports_ground_2 from "../assets/locations/sports-ground-2.webp";
import p_stationery_shop_1 from "../assets/locations/stationery-shop-1.webp";
import p_tapti_block_1 from "../assets/locations/tapti-block-1.webp";
import p_training_placement_cell_1 from "../assets/locations/training-placement-cell-1.webp";
import p_yamuna_block_1 from "../assets/locations/yamuna-block-1.webp";

// Photos keyed by stable database location ID.
const photosById = {
  "267b4264-ae63-4e60-ad0c-be4ec0266023": [
    { src: kirtiStambhPhoto, caption: null, altText: "Kirti Stambh" },
  ],
};

// Photos keyed by location name, so they also work for locations added later.
const photosByName = {
  "admission cell": [
    { src: p_admission_cell_1, caption: null, altText: "Admission Cell" },
    { src: p_admission_cell_2, caption: null, altText: "Admission Cell" },
  ],
  "amravati block": [
    { src: p_amravati_block_1, caption: null, altText: "Amravati Block" },
  ],
  "ayurveda medical college & research centre": [
    { src: p_amravati_block_1, caption: null, altText: "Ayurveda Medical College & Research Centre" },
  ],
  "auditorium": [
    { src: p_auditorium_1, caption: null, altText: "Auditorium" },
  ],
  "brahmputra block": [
    { src: p_brahmputra_block_1, caption: null, altText: "Brahmputra Block" },
  ],
  "cafeteria": [
    { src: p_sindhu_cafeteria_1, caption: null, altText: "Cafeteria" },
  ],
  "chambal block": [
    { src: p_chambal_block_1, caption: null, altText: "Chambal Block" },
  ],
  "ganga block": [
    { src: p_ganga_block_1, caption: null, altText: "Ganga Block" },
  ],
  "godawari block": [
    { src: p_godawari_block_1, caption: null, altText: "Godawari Block" },
  ],
  "gomti sumangalam boys hostel": [
    { src: p_gomti_hostel_1, caption: null, altText: "Gomti Sumangalam Boys Hostel" },
    { src: p_gomti_hostel_2, caption: null, altText: "Gomti Sumangalam Boys Hostel" },
  ],
  "gomti sumangalam girls hostel": [
    { src: p_gomti_hostel_1, caption: null, altText: "Gomti Sumangalam Girls Hostel" },
    { src: p_gomti_hostel_2, caption: null, altText: "Gomti Sumangalam Girls Hostel" },
  ],
  "jain temple": [
    { src: p_jain_temple_1, caption: null, altText: "Jain Temple" },
  ],
  "kaveri block": [
    { src: p_kaveri_block_1, caption: null, altText: "Kaveri Block" },
  ],
  "kirti stambh": [
    { src: p_kirti_stambh_2, caption: null, altText: "Kirti Stambh" },
  ],
  "krishna block": [
    { src: p_krishna_block_1, caption: null, altText: "Krishna Block" },
  ],
  "mahanadi block": [
    { src: p_mahanadi_hospital_1, caption: null, altText: "Mahanadi Block" },
    { src: p_mahanadi_hospital_2, caption: null, altText: "Mahanadi Block" },
  ],
  "mangalayatan hospital": [
    { src: p_mahanadi_hospital_1, caption: null, altText: "Mangalayatan Hospital" },
    { src: p_mahanadi_hospital_2, caption: null, altText: "Mangalayatan Hospital" },
  ],
  "mangalayatan entrance gate": [
    { src: p_entrance_gate_1, caption: null, altText: "Mangalayatan Entrance Gate" },
    { src: p_entrance_gate_2, caption: null, altText: "Mangalayatan Entrance Gate" },
  ],
  "nbh boys hostel": [
    { src: p_nbh_sharda_hostel_1, caption: "Sharda", altText: "NBH Boys Hostel" },
  ],
  "narmada block": [
    { src: p_narmada_block_1, caption: null, altText: "Narmada Block" },
  ],
  "online education cell": [
    { src: p_online_education_cell_1, caption: null, altText: "Online Education Cell" },
  ],
  "sabarmati block": [
    { src: p_sabarmati_block_1, caption: null, altText: "Sabarmati Block" },
  ],
  "saraswati block": [
    { src: p_saraswati_library_1, caption: null, altText: "Saraswati Block" },
  ],
  "central library": [
    { src: p_saraswati_library_1, caption: null, altText: "Central Library" },
  ],
  "shipra block": [
    { src: p_shipra_block_1, caption: null, altText: "Shipra Block" },
  ],
  "sindhu block": [
    { src: p_sindhu_cafeteria_1, caption: null, altText: "Sindhu Block" },
    { src: p_sindhu_block_2, caption: null, altText: "Sindhu Block" },
  ],
  "sports grounds": [
    { src: p_sports_ground_1, caption: null, altText: "Sports Grounds" },
    { src: p_sports_ground_2, caption: null, altText: "Sports Grounds" },
  ],
  "cricket ground": [
    { src: p_cricket_ground_1, caption: null, altText: "Cricket Ground" },
    { src: p_cricket_ground_2, caption: null, altText: "Cricket Ground" },
  ],
  "stationery shop": [
    { src: p_stationery_shop_1, caption: null, altText: "Stationery Shop" },
  ],
  "tapti block": [
    { src: p_tapti_block_1, caption: null, altText: "Tapti Block" },
  ],
  "training and placement cell": [
    { src: p_training_placement_cell_1, caption: null, altText: "Training and Placement Cell" },
  ],
  "yamuna block": [
    { src: p_yamuna_block_1, caption: null, altText: "Yamuna Block" },
  ],
};

const NO_PHOTOS = [];
const cache = new Map();

export function getLocationPhotos(location) {
  if (!location) return NO_PHOTOS;
  const name = location.name?.trim().toLowerCase() || "";
  const key = `${location.id}|${name}`;
  if (!cache.has(key)) {
    cache.set(key, [...(photosById[location.id] || []), ...(photosByName[name] || [])]);
  }
  return cache.get(key);
}
