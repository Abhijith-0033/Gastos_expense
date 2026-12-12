import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { COFFEE_CONFIG } from './coffeeConfig';

export interface OpenResult {
  success: boolean;
  copied?: boolean;
}

export async function openCoffeePage(): Promise<OpenResult> {
  try {
    await WebBrowser.openBrowserAsync(COFFEE_CONFIG.PAGE_URL);
    return { success: true };
  } catch {
    try {
      await Linking.openURL(COFFEE_CONFIG.PAGE_URL);
      return { success: true };
    } catch {
      return { success: false };
    }
  }
}

export async function openUpi(): Promise<OpenResult> {
  if (!COFFEE_CONFIG.UPI_ID) return { success: false };
  const url =
    'upi://pay?pa=' +
    encodeURIComponent(COFFEE_CONFIG.UPI_ID) +
    '&pn=' +
    encodeURIComponent(COFFEE_CONFIG.UPI_NAME) +
    '&cu=INR';
  try {
    await Linking.openURL(url);
    return { success: true };
  } catch {
    try {
      await Clipboard.setStringAsync(COFFEE_CONFIG.UPI_ID);
      return { success: false, copied: true };
    } catch {
      return { success: false, copied: false };
    }
  }
}
