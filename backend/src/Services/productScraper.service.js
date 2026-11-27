import axios from 'axios';
import Anthropic from '@anthropic-ai/sdk';
import { resolveAnthropicModel } from '../utils/anthropicModel.js';

/**
 * Scrapes an e-commerce product landing page URL, detects Shopify JSON, JSON-LD,
 * OpenGraph metadata, Meta Pixel ID, and extracts full commercial product intelligence
 * using Claude Sonnet with deterministic fallback.
 *
 * @param {string} rawUrl - Product Landing Page URL
 * @returns {Promise<Object>} Extracted product node fields
 */
export async function scrapeProductUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('Please enter a valid product landing page URL.');
  }

  let normalizedUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  const parsedUrl = new URL(normalizedUrl);
  const origin = parsedUrl.origin;
  const pathname = parsedUrl.pathname;

  const browserHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"macOS"',
  };

  let html = '';
  let shopifyJson = null;

  // Step A.1: If Shopify product URL, attempt fetching JSON API directly
  const shopifyMatch = pathname.match(/\/products\/([^/?#]+)/i);
  if (shopifyMatch && shopifyMatch[1]) {
    const handle = shopifyMatch[1];
    try {
      const shopifyRes = await axios.get(`${origin}/products/${handle}.json`, {
        headers: browserHeaders,
        timeout: 8000,
      });
      if (shopifyRes.data && shopifyRes.data.product) {
        shopifyJson = shopifyRes.data.product;
      }
    } catch {
      // Non-Shopify or protected endpoint; proceed to HTML scrape
    }
  }

  // Step A.2: Fetch HTML page
  try {
    const pageRes = await axios.get(normalizedUrl, {
      headers: browserHeaders,
      timeout: 12000,
      maxRedirects: 5,
    });
    html = typeof pageRes.data === 'string' ? pageRes.data : JSON.stringify(pageRes.data);
  } catch (err) {
    if (!shopifyJson) {
      throw new Error(`Failed to fetch product URL (${err.message}). Verify URL accessibility.`);
    }
  }

  // Extract Metadata: Title, Meta Tags, OpenGraph
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const ogTitleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
  const ogDescMatch = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i);
  const descMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
  const ogImageMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i);
  const ogPriceMatch = html.match(/<meta[^>]*property=["'](?:product:price:amount|og:price:amount)["'][^>]*content=["']([^"']+)["']/i);

  const rawTitle = (ogTitleMatch?.[1] || titleMatch?.[1] || shopifyJson?.title || 'Product Offering').trim();
  const rawDesc = (ogDescMatch?.[1] || descMatch?.[1] || shopifyJson?.body_html?.replace(/<[^>]+>/g, ' ') || '').trim();
  const rawImage = ogImageMatch?.[1] || shopifyJson?.images?.[0]?.src || '';

  // Extract JSON-LD Product Data
  let jsonLdProduct = null;
  const jsonLdMatches = html.match(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  if (jsonLdMatches) {
    for (const tag of jsonLdMatches) {
      try {
        const inner = tag.replace(/<script\b[^>]*>|<\/script>/gi, '').trim();
        const parsed = JSON.parse(inner);
        const candidates = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of candidates) {
          if (item['@type'] === 'Product' || item.type === 'Product') {
            jsonLdProduct = item;
            break;
          }
          if (Array.isArray(item['@graph'])) {
            const prodInGraph = item['@graph'].find((g) => g['@type'] === 'Product' || g.type === 'Product');
            if (prodInGraph) {
              jsonLdProduct = prodInGraph;
              break;
            }
          }
        }
      } catch {
        // Skip unparseable JSON-LD blocks
      }
      if (jsonLdProduct) break;
    }
  }

  // Scan inline scripts for Meta Pixel ID
  let detectedPixelId = '';
  const pixelMatch = html.match(/fbq\s*\(\s*['"]init['"]\s*,\s*['"](\d{10,20})['"]/i);
  if (pixelMatch && pixelMatch[1]) {
    detectedPixelId = pixelMatch[1];
  }

  // Clean visible text copy (up to 6,000 characters)
  const cleanBody = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 6000);

  // Deterministic values
  let detName = jsonLdProduct?.name || shopifyJson?.title || rawTitle.replace(/\s*[-–|].*$/, '').trim();
  let detImage = jsonLdProduct?.image?.[0] || jsonLdProduct?.image?.url || jsonLdProduct?.image || rawImage || '';
  if (typeof detImage === 'object') detImage = detImage.url || '';

  let detBasePrice = '';
  let detOfferPrice = '';
  if (shopifyJson?.variants?.[0]) {
    const v = shopifyJson.variants[0];
    detOfferPrice = Number(v.price) || '';
    detBasePrice = Number(v.compare_at_price) || detOfferPrice || '';
  } else if (jsonLdProduct?.offers) {
    const offers = Array.isArray(jsonLdProduct.offers) ? jsonLdProduct.offers[0] : jsonLdProduct.offers;
    detOfferPrice = Number(offers?.price || offers?.lowPrice) || '';
    detBasePrice = Number(offers?.highPrice || ogPriceMatch?.[1]) || detOfferPrice || '';
  } else if (ogPriceMatch?.[1]) {
    detOfferPrice = Number(ogPriceMatch[1]) || '';
    detBasePrice = detOfferPrice;
  }

  // Step B: AI Extraction via Claude (if API key available)
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
      const prompt = `You are an expert Performance Marketing Specialist and e-commerce strategist.
Analyze this scraped product landing page and extract structured product intelligence strictly in JSON format.

URL: ${normalizedUrl}
Title: ${rawTitle}
Meta Description: ${rawDesc}
Shopify Product Data: ${shopifyJson ? JSON.stringify(shopifyJson).slice(0, 2000) : 'None'}
JSON-LD Product: ${jsonLdProduct ? JSON.stringify(jsonLdProduct).slice(0, 1500) : 'None'}
Detected Pixel ID: ${detectedPixelId || 'None'}
Page Text: ${cleanBody.slice(0, 4000)}

Respond ONLY with a valid JSON object matching this schema:
{
  "product_name": "Concise high-converting product title",
  "category_format": "Physical Item",
  "seasonality": "Evergreen" or "Seasonal / Time-Bound",
  "base_price": number (original MRP or empty string),
  "offer_price": number (current sale price),
  "target_aov": number (estimated average order value),
  "flagship_usp": "Compelling 1-sentence core value proposition",
  "promo_code": "Promo or discount code if detected, else empty string",
  "default_media_url": "Direct image URL if detected, else '${detImage}'",
  "features_to_benefits": [
    {
      "feature": "Key technical or ingredient feature",
      "benefit": "Customer transformation benefit"
    },
    {
      "feature": "Key feature 2",
      "benefit": "Customer transformation benefit 2"
    }
  ],
  "trust_rating_badge": "e.g. 4.8★ Rated by 3,200+ buyers (or detected rating)",
  "risk_reversal": "e.g. 7-Day Money Back Guarantee / Free Returns",
  "web_tracking_pixel_id": "${detectedPixelId}"
}`;

      const aiRes = await anthropic.messages.create({
        model: resolveAnthropicModel(process.env.CLAUDE_MODEL),
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      });

      const text = aiRes.content?.[0]?.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsedData = JSON.parse(jsonMatch[0]);
        return {
          ...parsedData,
          web_landing_page_url: normalizedUrl,
          webLandingPageUrl: normalizedUrl,
          product_name: parsedData.product_name || detName,
          default_media_url: parsedData.default_media_url || detImage,
          web_tracking_pixel_id: parsedData.web_tracking_pixel_id || detectedPixelId,
        };
      }
    } catch (llmErr) {
      console.warn('Claude AI extraction failed, falling back to deterministic extraction:', llmErr.message);
    }
  }

  // Deterministic Fallback
  return {
    product_name: detName,
    category_format: 'Physical Item',
    seasonality: 'Evergreen',
    base_price: detBasePrice || '',
    offer_price: detOfferPrice || '',
    target_aov: detOfferPrice ? Math.round(Number(detOfferPrice) * 1.1) : '',
    flagship_usp: rawDesc.slice(0, 160) || 'Premium high-performance product engineered for exceptional quality.',
    promo_code: '',
    default_media_url: detImage,
    features_to_benefits: [
      {
        feature: 'High-grade craftsmanship & authentic formulation',
        benefit: 'Delivers reliable, visible results and long-lasting satisfaction',
      },
      {
        feature: 'Direct-to-consumer quality assurance',
        benefit: 'Maximum performance at optimal direct-brand pricing',
      },
    ],
    trust_rating_badge: '4.8★ Verified Buyer Reviews',
    risk_reversal: '100% Satisfaction Guarantee / Free Exchange',
    web_landing_page_url: normalizedUrl,
    webLandingPageUrl: normalizedUrl,
    web_tracking_pixel_id: detectedPixelId,
  };
}
