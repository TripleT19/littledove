import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/config';
import { getHostels, getOutlets } from '@/lib/api';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [hostels, outlets] = await Promise.all([getHostels(), getOutlets()]);
  const base = SITE.url;

  const statics: MetadataRoute.Sitemap = [
    '', '/restaurants', '/hostels', '/meal-plans',
    '/about', '/contact', '/book',
  ].map((p) => ({ url: base + p, lastModified: new Date(), changeFrequency: 'weekly', priority: p === '' ? 1 : 0.8 }));

  const hostelPages: MetadataRoute.Sitemap = hostels.map((h) => ({
    url: `${base}/hostels/${h.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  const outletPages: MetadataRoute.Sitemap = outlets.map((o) => ({
    url: `${base}/restaurants/${o.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  return [...statics, ...hostelPages, ...outletPages];
}