import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";


export interface ProductRecommendation {
  name: string;
  price: string;
  rating: string;
  availability: string;
  storeUrl: string;
  userReviewsSummary: string;
  reliability: string;
  keyFeatures: string[];
  pros: string[];
  cons: string[];
  verdict: string;
}

export interface SearchResult {
  bestProduct: ProductRecommendation;
  alternatives: ProductRecommendation[];
  mainstreamProducts: ProductRecommendation[];
  summary: string;
  sources: { title: string; uri: string }[];
}

const productSchema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Product name" },
    price: { type: Type.STRING, description: "Confirmed current price (must be verified on Amazon, Flipkart, or official site)" },
    rating: { type: Type.STRING, description: "Average rating or score" },
    availability: { type: Type.STRING, description: "Confirmed availability status and the store it was verified on (e.g., 'In Stock on Amazon', 'Available on Flipkart')" },
    storeUrl: { type: Type.STRING, description: "Direct URL link to the product on the store (e.g., Amazon, Flipkart, or official site)" },
    userReviewsSummary: { type: Type.STRING, description: "Summary of what real users are saying in their reviews" },
    reliability: { type: Type.STRING, description: "Assessment of long-term durability, brand trust, and build quality based on cross-referenced sources" },
    keyFeatures: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of 3-5 key features" },
    pros: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of pros" },
    cons: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of cons" },
    verdict: { type: Type.STRING, description: "Why someone should buy this" }
  },
  required: ["name", "price", "rating", "availability", "storeUrl", "userReviewsSummary", "reliability", "keyFeatures", "pros", "cons", "verdict"]
};

export async function searchProducts(query: string, apiKey: string): Promise<SearchResult> {
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Act as an elite product researcher, consumer advocate, and tech enthusiast. I am looking for "${query}".
    
    CRITICAL INSTRUCTION: Do NOT just return the most popular, mainstream, or top-sponsored results. I want you to perform a deep-web search. You must actively scour high-signal sources like niche subreddits (e.g., r/BuyItForLife, specialized hobbyist subreddits), specialized forums, independent reviewer blogs, and deep pages of e-commerce websites (Amazon, Flipkart) AND direct-to-consumer websites of lesser-known or emerging brands.
    
    CRITICAL VERIFICATION STEP: Before including ANY product in your final response, you MUST use Google Search to confirm its current price and in-stock availability specifically on Amazon, Flipkart, or the brand's official website. Do NOT include products that are out of stock, discontinued, or where the price cannot be verified.
    
    QUALITY & RELIABILITY STANDARDS (CRITICAL):
    1. Cross-reference multiple independent sources (Reddit, forums, specialized reviewers) to verify claims. Do not rely on a single site.
    2. Filter out SEO spam, sponsored content, and products with suspected fake reviews. Rely on genuine user consensus.
    3. Prioritize products with exceptional build quality, long-term durability, and proven customer support.
    4. If a product has known widespread defects, high return rates, or reliability issues, EXCLUDE IT entirely.
    
    Find the absolute #1 best "hidden gem" product that offers incredible value or unique features, and up to 5 other strong alternative hidden gems.
    ALSO, find exactly 3 mainstream, generic, or highly popular products in this category for comparison.
    
    Extract actual current prices, user ratings, availability status (you MUST explicitly state the store it was verified on, e.g., 'In Stock on Amazon', 'Available on Flipkart', 'In Stock on Official Site'), the direct store URL, specific features, and a summary of people's reviews directly from these product pages and brand websites. Focus deeply on their specific features, build quality, and real-world user feedback.
    
    CRITICAL SPEED OPTIMIZATION: Keep all text fields (userReviewsSummary, reliability, verdict, pros, cons) extremely concise and punchy (1-2 short sentences max). 
    
    Provide a concise analysis of why these specific products are better or more interesting than the standard mainstream choices.`,
    config: {
      temperature: 0.1,
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          bestProduct: productSchema,
          alternatives: {
            type: Type.ARRAY,
            items: productSchema,
            description: "Up to 5 alternative hidden gem products"
          },
          mainstreamProducts: {
            type: Type.ARRAY,
            items: productSchema,
            description: "Exactly 3 mainstream or generic popular products for comparison"
          },
          summary: { type: Type.STRING, description: "Overall summary of the product category and buying advice" }
        },
        required: ["bestProduct", "alternatives", "mainstreamProducts", "summary"]
      }
    }
  });

  const text = response.text;
  if (!text) {
    throw new Error("No response from AI");
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error("Failed to parse AI response");
  }

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources = chunks
    .map(chunk => chunk.web)
    .filter((web): web is { title: string; uri: string } => !!web);

  // Deduplicate sources by URI
  const uniqueSources = Array.from(new Map(sources.map(s => [s.uri, s])).values());

  return {
    ...parsed,
    sources: uniqueSources
  };
}
