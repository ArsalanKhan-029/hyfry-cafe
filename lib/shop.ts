export type ShopSettings = {
  isOpen: boolean;
  deliveryRadiusKm: number;
  closedMessage: string;
  hero_image_url: string | null;
  adminWhatsapp?: string;
};
