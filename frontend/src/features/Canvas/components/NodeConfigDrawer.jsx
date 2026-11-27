import React, { useState, useEffect } from 'react';
import { canvasService } from '../service/canvas.service.js';
import { mcpService } from '../../McpChannel/service/mcp.service.js';
import { extractSpreadsheetId } from '../utils/sheets.js';
import {
  META_PERFORMANCE_GOAL_MAP,
  CUSTOM_EVENT_TYPE_OPTIONS,
  CONVERSION_LOCATION_LABELS,
  resolvePerformanceGoalKey,
  META_ATTRIBUTION_OPTIONS,
  resolveAttributionKey,
  resolveAttributionSpec,
  resolveAttributionBadge,
} from '../config/metaPerformanceGoals.config.js';

export default function NodeConfigDrawer({
  node,
  parentNode,
  allNodes = [],
  isOpen,
  onClose,
  onUpdateNode,
  onSaveNode,
  onDeleteNode,
  onTriggerGenerate,
  onTriggerDeploy,
  onSyncBriefToFunnels,
}) {
  void onTriggerGenerate;
  void onTriggerDeploy;

  const isDummySheet = (s) => {
    if (!s) return true;
    const name = s.sheetName || '';
    const url = s.sheetUrl || '';
    const tabs = Array.isArray(s.tabs) ? s.tabs : [];
    if (name.includes('Copy of Tamil') || name.includes('Catalog_Master.xlsx')) return true;
    if (url.includes('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms')) return true;
    if (tabs.some((t) => t.name === 'Festive_Glow_Kits' || t.name === 'Daily_Skincare_Singles')) return true;
    return false;
  };

  const sanitizeWarehouseData = (data) => {
    if (!data) return {};
    const sheets = Array.isArray(data.sheets) ? data.sheets : [];
    const realSheets = sheets.filter((s) => !isDummySheet(s));
    const isDummyTitle =
      data.title === 'Copy of Tamil & New Uc...' ||
      data.title === 'Excel & Drive Warehouse' ||
      data.subtitle === 'Copy of Tamil & New Uc...' ||
      data.sheetName === 'Copy of Tamil & New Uc...';

    if (realSheets.length !== sheets.length || isDummyTitle) {
      const newTitle =
        realSheets.length > 0 && realSheets[0].sheetName
          ? `Storage: ${realSheets[0].sheetName}`
          : 'Data Warehouse (No Source Connected)';
      const newSubtitle =
        realSheets.length > 0
          ? `${realSheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${realSheets.length} sheet(s)`
          : 'No source connected';

      return {
        ...data,
        title: newTitle,
        label: newTitle,
        subtitle: newSubtitle,
        sheetName: realSheets.length > 0 ? realSheets[0].sheetName : '',
        sheets: realSheets,
      };
    }
    return data;
  };

  const createDefaultProduct = (idx = 1) => ({
    id: `prod_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
    product_name: '',
    productName: '',
    category_format: 'Physical Item',
    categoryFormat: 'Physical Item',
    seasonality: 'Evergreen',
    base_price: '',
    offer_price: '',
    target_aov: '',
    pricing: { basePrice: '', offerPrice: '', discountTag: '' },
    core_usp: '',
    coreUsp: '',
    promo_code: '',
    default_media_url: '',
    is_web_enabled: true,
    isWebEnabled: true,
    web_landing_page_url: '',
    web_tracking_pixel_id: '',
    is_mobile_enabled: false,
    isMobileEnabled: false,
    mobile_target_type: 'In-App Deep Linking',
    mobile_deep_link_url: '',
    features_to_benefits: [{ feature: '', benefit: '' }],
    featuresToBenefits: [{ feature: '', benefit: '' }],
    trust_badges: { ratingScore: '', guarantee: '' },
    trustBadges: { ratingScore: '', guarantee: '' },
    trust_rating_badge: '',
    risk_reversal: '',
  });

  const normalizeProductNodeData = (data) => {
    if (!data) return { products: [createDefaultProduct(1)] };
    if (Array.isArray(data.products) && data.products.length > 0) {
      return {
        ...data,
        products: data.products.map((p, idx) => ({
          ...createDefaultProduct(idx + 1),
          ...p,
          id: p.id || `prod_${Date.now()}_${idx + 1}`,
          product_name: p.product_name ?? p.productName ?? '',
          productName: p.product_name ?? p.productName ?? '',
          category_format: p.category_format ?? p.categoryFormat ?? 'Physical Item',
          categoryFormat: p.category_format ?? p.categoryFormat ?? 'Physical Item',
          seasonality: p.seasonality ?? 'Evergreen',
          base_price: p.base_price ?? p.pricing?.basePrice ?? '',
          offer_price: p.offer_price ?? p.pricing?.offerPrice ?? '',
          target_aov: p.target_aov ?? p.targetAov ?? '',
          pricing: {
            basePrice: p.pricing?.basePrice ?? p.base_price ?? '',
            offerPrice: p.pricing?.offerPrice ?? p.offer_price ?? '',
            discountTag: p.pricing?.discountTag ?? p.promo_code ?? '',
          },
          core_usp: p.core_usp ?? p.coreUsp ?? '',
          coreUsp: p.core_usp ?? p.coreUsp ?? '',
          promo_code: p.promo_code ?? p.promoCode ?? '',
          default_media_url: p.default_media_url ?? p.defaultMediaUrl ?? '',
          is_web_enabled: p.is_web_enabled !== undefined ? Boolean(p.is_web_enabled) : (p.isWebEnabled !== undefined ? Boolean(p.isWebEnabled) : true),
          isWebEnabled: p.is_web_enabled !== undefined ? Boolean(p.is_web_enabled) : (p.isWebEnabled !== undefined ? Boolean(p.isWebEnabled) : true),
          web_landing_page_url: p.web_landing_page_url ?? p.webLandingPageUrl ?? p.landingPageUrl ?? '',
          web_tracking_pixel_id: p.web_tracking_pixel_id ?? p.webTrackingPixelId ?? '',
          is_mobile_enabled: p.is_mobile_enabled !== undefined ? Boolean(p.is_mobile_enabled) : Boolean(p.isMobileEnabled),
          isMobileEnabled: p.is_mobile_enabled !== undefined ? Boolean(p.is_mobile_enabled) : Boolean(p.isMobileEnabled),
          mobile_target_type: p.mobile_target_type ?? p.mobileTargetType ?? 'In-App Deep Linking',
          mobile_deep_link_url: p.mobile_deep_link_url ?? p.mobileDeepLinkUrl ?? p.app_deep_link_uri ?? '',
          features_to_benefits: Array.isArray(p.features_to_benefits) && p.features_to_benefits.length > 0
            ? p.features_to_benefits
            : Array.isArray(p.featuresToBenefits) && p.featuresToBenefits.length > 0
            ? p.featuresToBenefits
            : [{ feature: '', benefit: '' }],
          featuresToBenefits: Array.isArray(p.features_to_benefits) && p.features_to_benefits.length > 0
            ? p.features_to_benefits
            : Array.isArray(p.featuresToBenefits) && p.featuresToBenefits.length > 0
            ? p.featuresToBenefits
            : [{ feature: '', benefit: '' }],
          trust_badges: p.trust_badges ?? p.trustBadges ?? { ratingScore: '', guarantee: '' },
          trustBadges: p.trust_badges ?? p.trustBadges ?? { ratingScore: '', guarantee: '' },
          trust_rating_badge: p.trust_rating_badge ?? p.trustBadges?.ratingScore ?? '',
          risk_reversal: p.risk_reversal ?? p.trustBadges?.guarantee ?? '',
        })),
      };
    }

    const singleProduct = {
      ...createDefaultProduct(1),
      ...data,
      id: `prod_${Date.now()}_1`,
      product_name: data.product_name ?? data.productName ?? '',
      productName: data.product_name ?? data.productName ?? '',
      category_format: data.category_format ?? data.categoryFormat ?? 'Physical Item',
      categoryFormat: data.category_format ?? data.categoryFormat ?? 'Physical Item',
      seasonality: data.seasonality ?? 'Evergreen',
      base_price: data.base_price ?? data.pricing?.basePrice ?? '',
      offer_price: data.offer_price ?? data.pricing?.offerPrice ?? '',
      target_aov: data.target_aov ?? data.targetAov ?? '',
      pricing: {
        basePrice: data.pricing?.basePrice ?? data.base_price ?? '',
        offerPrice: data.pricing?.offerPrice ?? data.offer_price ?? '',
        discountTag: data.pricing?.discountTag ?? data.promo_code ?? '',
      },
      core_usp: data.core_usp ?? data.coreUsp ?? '',
      coreUsp: data.core_usp ?? data.coreUsp ?? '',
      promo_code: data.promo_code ?? data.promoCode ?? '',
      default_media_url: data.default_media_url ?? data.defaultMediaUrl ?? '',
      is_web_enabled: data.is_web_enabled !== undefined ? Boolean(data.is_web_enabled) : (data.isWebEnabled !== undefined ? Boolean(data.isWebEnabled) : true),
      isWebEnabled: data.is_web_enabled !== undefined ? Boolean(data.is_web_enabled) : (data.isWebEnabled !== undefined ? Boolean(data.isWebEnabled) : true),
      web_landing_page_url: data.web_landing_page_url ?? data.webLandingPageUrl ?? data.landingPageUrl ?? '',
      web_tracking_pixel_id: data.web_tracking_pixel_id ?? data.webTrackingPixelId ?? '',
      is_mobile_enabled: data.is_mobile_enabled !== undefined ? Boolean(data.is_mobile_enabled) : Boolean(data.isMobileEnabled),
      isMobileEnabled: data.is_mobile_enabled !== undefined ? Boolean(data.is_mobile_enabled) : Boolean(data.isMobileEnabled),
      mobile_target_type: data.mobile_target_type ?? data.mobileTargetType ?? 'In-App Deep Linking',
      mobile_deep_link_url: data.mobile_deep_link_url ?? data.mobileDeepLinkUrl ?? data.app_deep_link_uri ?? '',
      features_to_benefits: Array.isArray(data.features_to_benefits) && data.features_to_benefits.length > 0
        ? data.features_to_benefits
        : Array.isArray(data.featuresToBenefits) && data.featuresToBenefits.length > 0
        ? data.featuresToBenefits
        : [{ feature: '', benefit: '' }],
      featuresToBenefits: Array.isArray(data.features_to_benefits) && data.features_to_benefits.length > 0
        ? data.features_to_benefits
        : Array.isArray(data.featuresToBenefits) && data.featuresToBenefits.length > 0
        ? data.featuresToBenefits
        : [{ feature: '', benefit: '' }],
      trust_badges: data.trust_badges ?? data.trustBadges ?? { ratingScore: '', guarantee: '' },
      trustBadges: data.trust_badges ?? data.trustBadges ?? { ratingScore: '', guarantee: '' },
      trust_rating_badge: data.trust_rating_badge ?? data.trustBadges?.ratingScore ?? '',
      risk_reversal: data.risk_reversal ?? data.trustBadges?.guarantee ?? '',
    };

    return {
      ...data,
      products: [singleProduct],
    };
  };

  const [formData, setFormData] = useState(() => {
    if (!node) return {};
    if (node.type === 'data_warehouse') return sanitizeWarehouseData(node.data);
    if (node.type === 'product') return normalizeProductNodeData(node.data);
    if (node.type === 'ad_channel') {
      const attrKey = resolveAttributionKey(
        node.data?.attributionSetting || node.data?.attribution_setting || '7d_click_1d_view'
      );
      const attrSpec = resolveAttributionSpec(
        Array.isArray(node.data?.attribution_spec) && node.data?.attribution_spec.length > 0
          ? node.data?.attribution_spec
          : attrKey
      );
      return {
        ...node.data,
        attributionSetting: attrKey,
        attribution_setting: attrKey,
        attribution_spec: attrSpec,
      };
    }
    return { ...node.data };
  });

  const [expandedProductIds, setExpandedProductIds] = useState(() => {
    if (node?.type === 'product') {
      const normalized = normalizeProductNodeData(node.data);
      const firstId = normalized.products?.[0]?.id || 'prod_0';
      return new Set([firstId]);
    }
    return new Set();
  });
  const [scrapingProductIndex, setScrapingProductIndex] = useState(null);

  const [activeSubTab, setActiveSubTab] = useState('excel'); // 'excel' | 'gsheets' | 'gdrive_oauth'
  const [newSheetUrl, setNewSheetUrl] = useState('');
  const [isParsingSheet, setIsParsingSheet] = useState(false);
  const [isRecheckingLinks, setIsRecheckingLinks] = useState(false);
  const [syncingSheetId, setSyncingSheetId] = useState(null);
  const [googleAuthStatus, setGoogleAuthStatus] = useState({ connected: false, googleEmail: '', googleName: '' });
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const [mediaCheckStatus, setMediaCheckStatus] = useState({});
  void mediaCheckStatus;
  const [mcpStatus, setMcpStatus] = useState({ connected: true, accounts: [] });
  const [statusMessage, setStatusMessage] = useState(null);

  // Sync state when node changes
  useEffect(() => {
    if (!node) return;
    let cleanData;
    if (node.type === 'data_warehouse') {
      cleanData = sanitizeWarehouseData(node.data);
    } else if (node.type === 'product') {
      cleanData = normalizeProductNodeData(node.data);
      if (cleanData.products?.length > 0) {
        setExpandedProductIds((prev) => {
          if (prev && prev.size > 0) return prev;
          return new Set([cleanData.products[0].id]);
        });
      }
    } else if (node.type === 'ad_channel') {
      const goalKey = resolvePerformanceGoalKey(node.data);
      const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
      const initialConvLoc = node.data?.conversion_location || node.data?.destination_type || goalDef.default_conversion_location;
      const validConvLoc = goalDef.allowed_conversion_locations.includes(initialConvLoc)
        ? initialConvLoc
        : goalDef.default_conversion_location;
      const initialCustomEvent = node.data?.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE';
      const initialAttrKey = resolveAttributionKey(
        node.data?.attributionSetting || node.data?.attribution_setting || '7d_click_1d_view'
      );
      const initialAttrSpec = resolveAttributionSpec(
        Array.isArray(node.data?.attribution_spec) && node.data?.attribution_spec.length > 0
          ? node.data?.attribution_spec
          : initialAttrKey
      );

      cleanData = {
        ...node.data,
        performance_goal_key: goalKey,
        performance_goal_label: goalDef.label,
        optimization_goal: goalDef.optimization_goal,
        billing_event: goalDef.billing_event,
        campaign_objective: goalDef.campaign_objective,
        conversion_location: validConvLoc,
        destination_type: validConvLoc,
        custom_event_type: goalDef.requires_pixel_or_event ? initialCustomEvent : undefined,
        attributionSetting: initialAttrKey,
        attribution_setting: initialAttrKey,
        attribution_spec: initialAttrSpec,
        funnelEvent: goalDef.label,
        subtitle: `[${goalDef.campaign_objective}] • ${goalDef.optimization_goal}`,
      };
    } else {
      cleanData = { ...node.data };
    }
    setFormData(cleanData);
    setStatusMessage(null);
  }, [node?.id, node?.data]);

  // Check MCP connection status for ad_channel using real API client
  useEffect(() => {
    if (node?.type === 'ad_channel') {
      mcpService
        .getStatus('default')
        .then((data) => {
          const conn = data?.connection || data;
          const isConn =
            (conn?.handshakeStatus === 'connected' || data?.handshakeStatus === 'connected') &&
            !conn?.lastError &&
            !conn?.error;
          const accounts = conn?.adAccounts || data?.adAccounts || [];
          const activeId = conn?.selectedAdAccountId || data?.selectedAdAccountId || accounts[0]?.id;

          setMcpStatus({
            connected: isConn,
            status: conn?.handshakeStatus || data?.handshakeStatus,
            accounts,
            activeAdAccountId: activeId,
            metaUserName: conn?.metaUserName || data?.metaUserName,
            error: conn?.lastError || conn?.error,
          });

          // Ensure formData reflects real connected account
          if (isConn && accounts.length > 0) {
            setFormData((prev) => ({
              ...prev,
              adAccountId:
                prev.adAccountId && accounts.some((a) => a.id === prev.adAccountId)
                  ? prev.adAccountId
                  : activeId,
            }));
          }
        })
        .catch((err) => {
          console.warn('Drawer MCP status check fallback:', err.message);
          setMcpStatus({ connected: false, error: err.message });
        });
    }
  }, [node?.id, node?.type]);

  // Check Google OAuth status for data_warehouse node
  useEffect(() => {
    if (node?.type === 'data_warehouse') {
      canvasService
        .getGoogleStatus('default')
        .then((res) => {
          if (res?.success) {
            setGoogleAuthStatus({
              connected: Boolean(res.connected),
              googleEmail: res.googleEmail || '',
              googleName: res.googleName || '',
            });
          }
        })
        .catch(() => {});
    }
  }, [node?.id, node?.type]);

  // Listen for Google OAuth popup callback message
  useEffect(() => {
    const handleGoogleOAuthMessage = (event) => {
      if (event.data?.type === 'GOOGLE_OAUTH_SUCCESS') {
        setGoogleAuthStatus({
          connected: true,
          googleEmail: event.data.email || 'Connected Account',
          googleName: '',
        });
        setStatusMessage({
          type: 'success',
          text: `Google Account connected successfully! (${event.data.email || 'Drive & Sheets'})`,
        });
        // Auto re-validate active sheet tabs if present
        if (formData.sheets && formData.sheets.length > 0) {
          handleRecheckLinks(0);
        }
      }
    };
    window.addEventListener('message', handleGoogleOAuthMessage);
    return () => window.removeEventListener('message', handleGoogleOAuthMessage);
  }, [formData.sheets]);

  // Automatic 300ms debounced tab-to-funnel matching whenever warehouse sheets/tabs change
  useEffect(() => {
    if (node?.type !== 'data_warehouse') return;
    const timer = setTimeout(() => {
      const activeTabs = [];
      (formData.sheets || []).forEach((s) => {
        (s.tabs || []).forEach((t) => {
          if (t.selected !== false && t.isSelected !== false) {
            activeTabs.push({ sheetName: s.sheetName, ...t });
          }
        });
      });

      if (!onUpdateNode || !Array.isArray(allNodes)) return;

      const adChannelNodes = allNodes.filter(
        (n) => n.type === 'ad_channel' && n.businessUnitId === node.businessUnitId
      );

      adChannelNodes.forEach((chNode) => {
        const funnels = chNode.data?.funnels || [];
        if (funnels.length === 0) return;

        let hasChanges = false;
        const updatedFunnels = funnels.map((f, idx) => {
          if (activeTabs.length === 0) {
            if (f.matched_worksheet_tab || f.matched_sheet_tab) {
              hasChanges = true;
              const copy = { ...f };
              delete copy.matched_worksheet_tab;
              delete copy.matched_sheet_tab;
              return copy;
            }
            return f;
          }

          const stage = (f.stage_type || f.classifiedStage || '').toUpperCase();
          let matched = null;
          if (stage === 'BOFU') {
            matched = activeTabs.find((t) => /bofu|retarget|cart|purchas|festive|glow/i.test(t.name)) || activeTabs[activeTabs.length - 1];
          } else if (stage === 'MOFU') {
            matched = activeTabs.find((t) => /mofu|engage|mid|consider/i.test(t.name)) || activeTabs[Math.floor(activeTabs.length / 2)];
          } else {
            matched = activeTabs.find((t) => /tofu|top|broad|prospect/i.test(t.name)) || activeTabs[0];
          }
          if (!matched) matched = activeTabs[idx % activeTabs.length];

          const tabName = matched.name || matched.tabName;
          if (f.matched_worksheet_tab !== tabName || f.matched_sheet_tab !== tabName) {
            hasChanges = true;
            return {
              ...f,
              matched_worksheet_tab: tabName,
              matched_sheet_tab: tabName,
            };
          }
          return f;
        });

        if (hasChanges) {
          onUpdateNode(chNode.id, {
            ...chNode.data,
            funnels: updatedFunnels,
          });
        }
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [formData.sheets, node?.id, node?.type, node?.businessUnitId, allNodes, onUpdateNode]);

  const parentTitle =
    parentNode?.data?.title ||
    parentNode?.data?.unitName ||
    parentNode?.data?.unit_name ||
    parentNode?.data?.productName ||
    'Business Unit';

  // Config category and icons
  const getConfigMeta = () => {
    switch (node.type) {
      case 'data_warehouse':
        return {
          title: formData.title || formData.label || 'Data Warehouse (No Source Connected)',
          category: 'STORAGE CONFIGURATION',
          icon: '🗄️',
        };
      case 'business_unit':
        return {
          title: formData.unitName || formData.unit_name || 'Business Unit',
          category: 'ORGANIZATION CONFIGURATION',
          icon: '🏢',
        };
      case 'product': {
        const pList = Array.isArray(formData.products) && formData.products.length > 0 ? formData.products : null;
        let pTitle = formData.productName || formData.product_name || 'Product Offering';
        if (pList) {
          pTitle = pList.length > 1
            ? `${pList[0].product_name || pList[0].productName || 'Product 1'} (+${pList.length - 1} more)`
            : (pList[0].product_name || pList[0].productName || 'Product Offering');
        }
        return {
          title: pTitle,
          category: 'OFFERING CONFIGURATION',
          icon: '📦',
        };
      }
      case 'marketing_brief':
        return {
          title: formData.title || 'Marketing Brief',
          category: 'CAMPAIGN BRIEF CONFIGURATION',
          icon: '📄',
        };
      case 'ad_channel': {
        const rawName = formData.account_name || (formData.accountName ? formData.accountName.replace(/\s*\([^)]*\)$/, '').trim() : '');
        const cleanAccId = formData.ad_account_id || formData.adAccountId || (formData.account_id ? `act_${formData.account_id}` : '');
        const dynamicTitle = rawName
          ? `Meta Ads: ${rawName}${cleanAccId ? ` (${cleanAccId})` : ''}`
          : cleanAccId
          ? `Meta Ads: ${cleanAccId}`
          : formData.label || formData.title || 'Meta Ads: Select Account';

        return {
          title: dynamicTitle,
          category: 'CHANNEL CONFIGURATION',
          icon: '📢',
        };
      }
      default:
        return {
          title: formData.title || 'Flow Node',
          category: 'START CONTEXT CONFIGURATION',
          icon: '👤',
        };
    }
  };

  const meta = getConfigMeta();

  const handleFieldChange = (field, val) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleNestedChange = (parentField, childField, val) => {
    setFormData((prev) => ({
      ...prev,
      [parentField]: {
        ...(prev[parentField] || {}),
        [childField]: val,
      },
    }));
  };

  // ================= MULTI-PRODUCT MANAGEMENT HANDLERS =================
  const handleAddProduct = () => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    const newIndex = currentProducts.length + 1;
    const newProd = createDefaultProduct(newIndex);
    const updatedProducts = [...currentProducts, newProd];

    setExpandedProductIds((prev) => new Set([...prev, newProd.id]));

    const firstTitle = updatedProducts[0].product_name || updatedProducts[0].productName || 'Product 1';
    const newTitle = updatedProducts.length > 1 ? `${firstTitle} (+${updatedProducts.length - 1} more)` : firstTitle;
    const newSubtitle = `${updatedProducts.length} Product${updatedProducts.length > 1 ? 's' : ''} Configured`;

    const updatedData = {
      ...formData,
      title: newTitle,
      label: newTitle,
      subtitle: newSubtitle,
      products: updatedProducts,
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    setStatusMessage({ type: 'info', text: `Added Product #${newIndex} to Business Unit offering.` });
  };

  const handleDeleteProduct = (pIdx) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (currentProducts.length <= 1) {
      setStatusMessage({ type: 'error', text: 'At least one product offering must remain configured.' });
      return;
    }

    const deletedProd = currentProducts[pIdx];
    const updatedProducts = currentProducts.filter((_, idx) => idx !== pIdx);

    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (deletedProd?.id) next.delete(deletedProd.id);
      if (next.size === 0 && updatedProducts[0]?.id) next.add(updatedProducts[0].id);
      return next;
    });

    const firstTitle = updatedProducts[0]?.product_name || updatedProducts[0]?.productName || 'Product Offering';
    const newTitle = updatedProducts.length > 1 ? `${firstTitle} (+${updatedProducts.length - 1} more)` : firstTitle;
    const newSubtitle = `${updatedProducts.length} Product${updatedProducts.length > 1 ? 's' : ''} Configured`;

    const updatedData = {
      ...formData,
      title: newTitle,
      label: newTitle,
      subtitle: newSubtitle,
      products: updatedProducts,
      ...(updatedProducts[0] ? {
        productName: updatedProducts[0].product_name,
        product_name: updatedProducts[0].product_name,
        categoryFormat: updatedProducts[0].category_format,
        category_format: updatedProducts[0].category_format,
        base_price: updatedProducts[0].base_price,
        offer_price: updatedProducts[0].offer_price,
        pricing: updatedProducts[0].pricing,
        coreUsp: updatedProducts[0].core_usp,
        core_usp: updatedProducts[0].core_usp,
        promo_code: updatedProducts[0].promo_code,
        web_landing_page_url: updatedProducts[0].web_landing_page_url,
        features_to_benefits: updatedProducts[0].features_to_benefits,
        featuresToBenefits: updatedProducts[0].features_to_benefits,
      } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    setStatusMessage({ type: 'success', text: `Removed product "${deletedProd?.product_name || `Product #${pIdx + 1}`}".` });
  };

  const handleToggleProductExpand = (productId) => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const handleProductFieldChange = (pIdx, field, value) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (!currentProducts[pIdx]) return;

    const targetProd = { ...currentProducts[pIdx], [field]: value };

    // Synchronize dual aliases
    if (field === 'product_name') targetProd.productName = value;
    if (field === 'productName') targetProd.product_name = value;
    if (field === 'core_usp') targetProd.coreUsp = value;
    if (field === 'coreUsp') targetProd.core_usp = value;
    if (field === 'category_format') targetProd.categoryFormat = value;
    if (field === 'categoryFormat') targetProd.category_format = value;
    if (field === 'base_price') {
      targetProd.pricing = { ...(targetProd.pricing || {}), basePrice: value };
    }
    if (field === 'offer_price') {
      targetProd.pricing = { ...(targetProd.pricing || {}), offerPrice: value };
    }
    if (field === 'target_aov') targetProd.targetAov = value;
    if (field === 'promo_code') {
      targetProd.promoCode = value;
      targetProd.pricing = { ...(targetProd.pricing || {}), discountTag: value };
    }
    if (field === 'is_web_enabled') targetProd.isWebEnabled = value;
    if (field === 'is_mobile_enabled') targetProd.isMobileEnabled = value;
    if (field === 'web_landing_page_url') {
      targetProd.webLandingPageUrl = value;
      targetProd.landingPageUrl = value;
    }
    if (field === 'mobile_deep_link_url') {
      targetProd.mobileDeepLinkUrl = value;
      targetProd.app_deep_link_uri = value;
    }
    if (field === 'mobile_app_id') {
      targetProd.mobileAppId = value;
      targetProd.meta_app_id = value;
    }

    currentProducts[pIdx] = targetProd;

    const firstTitle = currentProducts[0]?.product_name || currentProducts[0]?.productName || 'Product Offering';
    const newTitle = currentProducts.length > 1 ? `${firstTitle} (+${currentProducts.length - 1} more)` : firstTitle;
    const newSubtitle = `${currentProducts.length} Product${currentProducts.length > 1 ? 's' : ''} Configured`;

    const updatedData = {
      ...formData,
      title: newTitle,
      label: newTitle,
      subtitle: newSubtitle,
      products: currentProducts,
      ...(pIdx === 0 ? {
        productName: targetProd.product_name,
        product_name: targetProd.product_name,
        categoryFormat: targetProd.category_format,
        category_format: targetProd.category_format,
        base_price: targetProd.base_price,
        offer_price: targetProd.offer_price,
        pricing: targetProd.pricing,
        coreUsp: targetProd.core_usp,
        core_usp: targetProd.core_usp,
        promo_code: targetProd.promo_code,
        web_landing_page_url: targetProd.web_landing_page_url,
        features_to_benefits: targetProd.features_to_benefits,
        featuresToBenefits: targetProd.features_to_benefits,
      } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  const handleProductNestedChange = (pIdx, parentField, childField, value) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (!currentProducts[pIdx]) return;

    const targetProd = {
      ...currentProducts[pIdx],
      [parentField]: {
        ...(currentProducts[pIdx][parentField] || {}),
        [childField]: value,
      },
    };

    if (parentField === 'pricing') {
      if (childField === 'basePrice') targetProd.base_price = value;
      if (childField === 'offerPrice') targetProd.offer_price = value;
    }
    if (parentField === 'trustBadges' || parentField === 'trust_badges') {
      if (childField === 'ratingScore') targetProd.trust_rating_badge = value;
      if (childField === 'guarantee') targetProd.risk_reversal = value;
    }

    currentProducts[pIdx] = targetProd;

    const updatedData = {
      ...formData,
      products: currentProducts,
      ...(pIdx === 0 ? {
        [parentField]: targetProd[parentField],
        base_price: targetProd.base_price,
        offer_price: targetProd.offer_price,
      } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  // Dynamic Features-to-Benefits strictly scoped per Product Index
  const handleAddFeaturePairForProduct = (pIdx) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (!currentProducts[pIdx]) return;

    const prod = { ...currentProducts[pIdx] };
    const currentFeatures = Array.isArray(prod.features_to_benefits)
      ? [...prod.features_to_benefits]
      : Array.isArray(prod.featuresToBenefits)
      ? [...prod.featuresToBenefits]
      : [];

    currentFeatures.push({ feature: '', benefit: '' });
    prod.features_to_benefits = currentFeatures;
    prod.featuresToBenefits = currentFeatures;
    currentProducts[pIdx] = prod;

    const updatedData = {
      ...formData,
      products: currentProducts,
      ...(pIdx === 0 ? { features_to_benefits: currentFeatures, featuresToBenefits: currentFeatures } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  const handleUpdateFeaturePairForProduct = (pIdx, fIdx, subField, value) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (!currentProducts[pIdx]) return;

    const prod = { ...currentProducts[pIdx] };
    const currentFeatures = (prod.features_to_benefits || []).map((f, i) =>
      i === fIdx ? { ...f, [subField]: value } : f
    );

    prod.features_to_benefits = currentFeatures;
    prod.featuresToBenefits = currentFeatures;
    currentProducts[pIdx] = prod;

    const updatedData = {
      ...formData,
      products: currentProducts,
      ...(pIdx === 0 ? { features_to_benefits: currentFeatures, featuresToBenefits: currentFeatures } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  const handleDeleteFeaturePairForProduct = (pIdx, fIdx) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    if (!currentProducts[pIdx]) return;

    const prod = { ...currentProducts[pIdx] };
    const currentFeatures = (prod.features_to_benefits || []).filter((_, i) => i !== fIdx);

    prod.features_to_benefits = currentFeatures;
    prod.featuresToBenefits = currentFeatures;
    currentProducts[pIdx] = prod;

    const updatedData = {
      ...formData,
      products: currentProducts,
      ...(pIdx === 0 ? { features_to_benefits: currentFeatures, featuresToBenefits: currentFeatures } : {}),
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  // 1-Click Scrape & Auto-Fill Product from Landing Page URL for specific product
  const handleScrapeForProduct = async (pIdx) => {
    const currentProducts = Array.isArray(formData.products) ? [...formData.products] : [];
    const prod = currentProducts[pIdx];
    if (!prod) return;

    const url = prod.web_landing_page_url || prod.webLandingPageUrl || prod.landingPageUrl || prod.landing_page_url;
    if (!url || !url.startsWith('http')) {
      setStatusMessage({ type: 'error', text: `Please enter a valid HTTP/HTTPS landing page URL for Product #${pIdx + 1}.` });
      return;
    }

    setScrapingProductIndex(pIdx);
    setStatusMessage({ type: 'info', text: `Scraping & extracting details for Product #${pIdx + 1}...` });

    try {
      const data = await canvasService.scrapeAndAutoFillProduct(url);
      if (data) {
        const updatedProd = {
          ...prod,
          product_name: data.product_name || prod.product_name || '',
          productName: data.product_name || prod.productName || '',
          category_format: data.category_format || prod.category_format || 'Physical Item',
          categoryFormat: data.category_format || prod.categoryFormat || 'Physical Item',
          core_usp: data.core_usp || prod.core_usp || '',
          coreUsp: data.core_usp || prod.coreUsp || '',
          base_price: data.base_price || prod.base_price || '',
          offer_price: data.offer_price || prod.offer_price || '',
          target_aov: data.target_aov || prod.target_aov || '',
          pricing: {
            basePrice: data.base_price || prod.pricing?.basePrice || '',
            offerPrice: data.offer_price || prod.pricing?.offerPrice || '',
            discountTag: prod.pricing?.discountTag || '',
          },
          features_to_benefits: data.features_to_benefits?.length
            ? data.features_to_benefits
            : prod.features_to_benefits,
          featuresToBenefits: data.features_to_benefits?.length
            ? data.features_to_benefits
            : prod.featuresToBenefits,
          trust_badges: data.trust_badges || prod.trust_badges,
          trustBadges: data.trust_badges || prod.trustBadges,
          trust_rating_badge: data.trust_badges?.ratingScore || prod.trust_rating_badge || '',
          risk_reversal: data.trust_badges?.guarantee || prod.risk_reversal || '',
          seasonality: data.seasonality || prod.seasonality || 'Evergreen',
          web_tracking_pixel_id: data.web_tracking_pixel_id || prod.web_tracking_pixel_id || '',
        };

        currentProducts[pIdx] = updatedProd;

        const firstTitle = currentProducts[0]?.product_name || currentProducts[0]?.productName || 'Product Offering';
        const newTitle = currentProducts.length > 1 ? `${firstTitle} (+${currentProducts.length - 1} more)` : firstTitle;
        const newSubtitle = `${currentProducts.length} Product${currentProducts.length > 1 ? 's' : ''} Configured`;

        const updatedData = {
          ...formData,
          title: newTitle,
          label: newTitle,
          subtitle: newSubtitle,
          products: currentProducts,
          ...(pIdx === 0 ? {
            productName: updatedProd.product_name,
            product_name: updatedProd.product_name,
            categoryFormat: updatedProd.category_format,
            category_format: updatedProd.category_format,
            base_price: updatedProd.base_price,
            offer_price: updatedProd.offer_price,
            pricing: updatedProd.pricing,
            coreUsp: updatedProd.core_usp,
            core_usp: updatedProd.core_usp,
            web_landing_page_url: updatedProd.web_landing_page_url,
            features_to_benefits: updatedProd.features_to_benefits,
            featuresToBenefits: updatedProd.features_to_benefits,
          } : {}),
        };

        setFormData(updatedData);
        onUpdateNode?.(node.id, updatedData);
        setStatusMessage({ type: 'success', text: `✓ Auto-filled Product #${pIdx + 1} ("${data.product_name}") from URL!` });
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: `Scraping failed: ${err.message}` });
    } finally {
      setScrapingProductIndex(null);
    }
  };

  // 100% Real Spreadsheet Parser: Upload Excel/CSV
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsingSheet(true);
    setStatusMessage({ type: 'info', text: `Parsing spreadsheet: ${file.name}...` });

    try {
      const parsed = await canvasService.parseSpreadsheet({ file });
      if (parsed.success) {
        const newSheet = {
          id: `sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sheetName: parsed.sheetName || file.name,
          sheetUrl: `Local File: ${file.name}`,
          sourceType: 'excel',
          connectedAt: new Date().toISOString(),
          tabs: parsed.tabs || [],
        };

        const existingSheets = (formData.sheets || []).filter((s) => !isDummySheet(s));
        const existingIdx = existingSheets.findIndex((s) => s.sheetName === newSheet.sheetName);
        let updatedSheets;
        if (existingIdx !== -1) {
          updatedSheets = [...existingSheets];
          updatedSheets[existingIdx] = {
            ...updatedSheets[existingIdx],
            tabs: newSheet.tabs,
            connectedAt: newSheet.connectedAt,
          };
        } else {
          updatedSheets = [...existingSheets, newSheet];
        }

        const newTitle = updatedSheets.length === 1
          ? `Storage: ${updatedSheets[0].sheetName}`
          : `Storage: ${updatedSheets.length} Spreadsheets Connected`;
        const updatedData = {
          ...formData,
          title: newTitle,
          label: newTitle,
          subtitle: `${updatedSheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${updatedSheets.length} sheet(s)`,
          sheetName: updatedSheets[0].sheetName,
          sheets: updatedSheets,
        };

        setFormData(updatedData);
        onUpdateNode?.(node.id, updatedData);
        onSaveNode?.(node.id, updatedData);
        setStatusMessage({
          type: 'success',
          text: `Parsed ${parsed.tabCount} worksheet tab(s) with real data from ${file.name}!`,
        });
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: `Failed to parse file: ${err.message}` });
    } finally {
      setIsParsingSheet(false);
      e.target.value = '';
    }
  };

  // 100% Real Spreadsheet Parser: Connect Google Sheet URL
  const handleConnectSheetUrl = async () => {
    const rawInput = newSheetUrl.trim();
    if (!rawInput) return;

    const sheetId = extractSpreadsheetId(rawInput);
    const cleanUrl = rawInput.includes('docs.google.com/spreadsheets')
      ? rawInput
      : `https://docs.google.com/spreadsheets/d/${sheetId}/edit`;

    const currentSourceType = activeSubTab === 'gdrive_oauth' ? 'gdrive_oauth' : 'gsheets';
    setIsParsingSheet(true);
    setStatusMessage({ type: 'info', text: 'Connecting & parsing Google Sheet...' });

    try {
      const parsed = await canvasService.parseSpreadsheet({ sheetUrl: rawInput });
      if (parsed.success) {
        const newSheet = {
          id: `sheet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sheetName: parsed.sheetName || 'Google Sheet Pipeline',
          sheetUrl: cleanUrl,
          spreadsheetId: sheetId,
          sourceType: currentSourceType,
          connectedAt: new Date().toISOString(),
          tabs: parsed.tabs || [],
        };

        const existingSheets = (formData.sheets || []).filter((s) => !isDummySheet(s));
        const existingIdx = existingSheets.findIndex(
          (s) => (sheetId && s.spreadsheetId === sheetId) || (s.sheetUrl && extractSpreadsheetId(s.sheetUrl) === sheetId)
        );

        let updatedSheets;
        if (existingIdx !== -1) {
          updatedSheets = [...existingSheets];
          updatedSheets[existingIdx] = {
            ...updatedSheets[existingIdx],
            sheetName: newSheet.sheetName,
            tabs: newSheet.tabs,
            connectedAt: newSheet.connectedAt,
          };
        } else {
          updatedSheets = [...existingSheets, newSheet];
        }

        const newTitle = updatedSheets.length === 1
          ? `Storage: ${updatedSheets[0].sheetName}`
          : `Storage: ${updatedSheets.length} Spreadsheets Connected`;

        const updatedData = {
          ...formData,
          title: newTitle,
          label: newTitle,
          subtitle: `${updatedSheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${updatedSheets.length} sheet(s)`,
          sheetName: updatedSheets[0].sheetName,
          sheets: updatedSheets,
        };

        setFormData(updatedData);
        onUpdateNode?.(node.id, updatedData);
        onSaveNode?.(node.id, updatedData);
        setNewSheetUrl('');
        setStatusMessage({
          type: 'success',
          text: `Connected! ${updatedSheets.length > 1 ? `Added Sheet #${updatedSheets.length}: ` : ''}"${newSheet.sheetName}" with ${parsed.tabCount} worksheet tabs.`,
        });
      }
    } catch (err) {
      if (err.response?.data?.requiresGoogleOAuth) {
        setStatusMessage({
          type: 'error',
          text: 'Private Google Sheet detected! Please authorize access in the 🔐 Google Drive OAuth tab.',
        });
        setActiveSubTab('gdrive_oauth');
      } else {
        setStatusMessage({ type: 'error', text: `Sheet error: ${err.response?.data?.error || err.message}` });
      }
    } finally {
      setIsParsingSheet(false);
    }
  };

  const handleConnectGoogle = async () => {
    setIsConnectingGoogle(true);
    setStatusMessage({ type: 'info', text: 'Opening Google OAuth authorization...' });
    try {
      const res = await canvasService.getGoogleAuthUrl('default');
      if (res?.authUrl) {
        const width = 600;
        const height = 700;
        const left = window.screen.width / 2 - width / 2;
        const top = window.screen.height / 2 - height / 2;
        const popup = window.open(
          res.authUrl,
          'google_oauth_popup',
          `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,status=yes`
        );
        if (!popup || popup.closed || typeof popup.closed === 'undefined') {
          window.location.href = res.authUrl;
        }
      } else {
        setStatusMessage({ type: 'error', text: res?.message || res?.error || 'Could not initiate Google OAuth.' });
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || err.response?.data?.error || err.message;
      setStatusMessage({ type: 'error', text: `Google OAuth error: ${errMsg}` });
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!window.confirm('Disconnect Google Drive and revoke private access?')) return;
    try {
      await canvasService.disconnectGoogle('default');
      setGoogleAuthStatus({ connected: false, googleEmail: '', googleName: '' });
      setStatusMessage({ type: 'success', text: 'Google Account disconnected.' });
    } catch (err) {
      setStatusMessage({ type: 'error', text: `Failed to disconnect: ${err.message}` });
    }
  };

  const handleToggleTab = (sheetId, tabIndex) => {
    const sheets = (formData.sheets || []).map((s, currentSIdx) => {
      const match = (s.id && s.id === sheetId) || currentSIdx === sheetId || s.sheetName === sheetId;
      if (!match) return s;

      const tabs = (s.tabs || []).map((t, currentTIdx) => {
        if (currentTIdx !== tabIndex) return t;
        const currentActive = t.selected !== false && t.isActive !== false;
        const isNowActive = !currentActive;
        return {
          ...t,
          selected: isNowActive,
          isActive: isNowActive,
          is_selected: isNowActive,
        };
      });
      return { ...s, tabs };
    });

    const updatedData = { ...formData, sheets };
    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    onSaveNode?.(node.id, updatedData);
  };

  const handleSelectAllTabs = (sheetId, selectAll = true) => {
    const sheets = (formData.sheets || []).map((s, currentSIdx) => {
      const match = (s.id && s.id === sheetId) || currentSIdx === sheetId || s.sheetName === sheetId;
      if (!match) return s;

      const tabs = (s.tabs || []).map((t) => ({
        ...t,
        selected: selectAll,
        isActive: selectAll,
        is_selected: selectAll,
      }));
      return { ...s, tabs };
    });

    const updatedData = { ...formData, sheets };
    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    onSaveNode?.(node.id, updatedData);
  };

  const handleUpdateTabField = (sheetId, tabIndex, field, value) => {
    const sheets = (formData.sheets || []).map((s, currentSIdx) => {
      const match = (s.id && s.id === sheetId) || currentSIdx === sheetId || s.sheetName === sheetId;
      if (!match) return s;

      const tabs = (s.tabs || []).map((t, currentTIdx) => {
        if (currentTIdx !== tabIndex) return t;
        return {
          ...t,
          [field]: value,
        };
      });
      return { ...s, tabs };
    });

    const updatedData = { ...formData, sheets };
    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    onSaveNode?.(node.id, updatedData);
  };

  const handleUpdateTabNote = (sheetId, tabIndex, note) => {
    const sheets = (formData.sheets || []).map((s, currentSIdx) => {
      const match = (s.id && s.id === sheetId) || currentSIdx === sheetId || s.sheetName === sheetId;
      if (!match) return s;

      const tabs = (s.tabs || []).map((t, currentTIdx) => {
        if (currentTIdx !== tabIndex) return t;
        return {
          ...t,
          descriptionNote: note,
          tab_description_note: note,
        };
      });
      return { ...s, tabs };
    });

    const updatedData = { ...formData, sheets };
    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
  };

  const handleDeleteSheet = (sheetId) => {
    const sheets = (formData.sheets || []).filter((s, currentSIdx) => {
      const match = (s.id && s.id === sheetId) || currentSIdx === sheetId || s.sheetName === sheetId;
      return !match;
    });

    let newTitle = 'Data Warehouse (No Source Connected)';
    let newSubtitle = 'No source connected';
    let newSheetName = '';

    if (sheets.length > 0) {
      const topSheet = sheets[0];
      newTitle = sheets.length === 1
        ? (topSheet.sheetName ? `Storage: ${topSheet.sheetName}` : 'Data Warehouse')
        : `Storage: ${sheets.length} Spreadsheets Connected`;
      newSubtitle = `${sheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${sheets.length} sheet(s)`;
      newSheetName = topSheet.sheetName || '';
    } else {
      // Clear any stale matched_worksheet_tab / matched_sheet_tab on ad_channel nodes in allNodes
      if (onUpdateNode && Array.isArray(allNodes)) {
        allNodes.forEach((n) => {
          if (n.type === 'ad_channel' && n.data?.funnels) {
            const clearedFunnels = n.data.funnels.map((f) => {
              const copy = { ...f };
              delete copy.matched_worksheet_tab;
              delete copy.matched_sheet_tab;
              return copy;
            });
            onUpdateNode(n.id, { ...n.data, funnels: clearedFunnels });
          }
        });
      }
    }

    const updatedData = {
      ...formData,
      sheets,
      title: newTitle,
      label: newTitle,
      subtitle: newSubtitle,
      sheetName: newSheetName,
    };

    setFormData(updatedData);
    onUpdateNode?.(node.id, updatedData);
    onSaveNode?.(node.id, updatedData);
    setStatusMessage({ type: 'info', text: 'Sheet removed.' });
  };

  const handleRecheckLinks = async (sheetId) => {
    const sheets = [...(formData.sheets || [])];
    const sIdx = sheets.findIndex((s, idx) => (s.id && s.id === sheetId) || idx === sheetId || s.sheetName === sheetId);
    if (sIdx === -1) return;
    const sheet = sheets[sIdx];
    if (!sheet || !sheet.tabs) return;

    const activeSyncId = sheet.id || sheet.sheetName || sIdx;
    setSyncingSheetId(activeSyncId);
    setIsRecheckingLinks(true);
    setStatusMessage({ type: 'info', text: `Re-verifying Google Drive links accessibility for "${sheet.sheetName}"...` });

    try {
      const resp = await canvasService.verifySpreadsheetLinks(sheet.tabs);
      if (resp.success && resp.tabs) {
        sheets[sIdx] = { ...sheet, tabs: resp.tabs };
        const updatedData = { ...formData, sheets };
        setFormData(updatedData);
        onUpdateNode?.(node.id, updatedData);
        onSaveNode?.(node.id, updatedData);
        setStatusMessage({
          type: 'success',
          text: `Drive links re-checked and updated successfully for "${sheet.sheetName}"!`,
        });
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: `Failed to verify links: ${err.message}` });
    } finally {
      setIsRecheckingLinks(false);
      setSyncingSheetId(null);
    }
  };

  // Real Drive / CDN Media URL Verification
  const handleVerifyMediaUrl = async (urlKey, urlVal) => {
    if (!urlVal) return;
    setMediaCheckStatus((prev) => ({ ...prev, [urlKey]: { checking: true } }));
    try {
      const res = await canvasService.verifyMediaUrl(urlVal);
      setMediaCheckStatus((prev) => ({
        ...prev,
        [urlKey]: { checking: false, valid: res.isValid, type: res.type, message: res.message },
      }));
    } catch (err) {
      setMediaCheckStatus((prev) => ({
        ...prev,
        [urlKey]: { checking: false, valid: false, message: err.message },
      }));
    }
  };
  void handleVerifyMediaUrl;

  // 100% Real Auto-Fill Marketing Brief with AI
  const handleAutoFillBrief = async () => {
    const connectedProduct = allNodes.find(
      (n) => n.type === 'product' && n.businessUnitId === node.businessUnitId
    );

    const productPayload = {
      productName: connectedProduct?.data?.productName || formData.coreOfferSummary || 'Featured Product',
      categoryFormat: connectedProduct?.data?.categoryFormat || 'Physical Item',
      basePrice: connectedProduct?.data?.pricing?.basePrice || 1999,
      offerPrice: connectedProduct?.data?.pricing?.offerPrice || 1399,
      coreUsp: connectedProduct?.data?.coreUsp || '',
      landingPageUrl: connectedProduct?.data?.landingPageUrl || '',
    };

    setIsAutoFilling(true);
    setStatusMessage({ type: 'info', text: 'AI Strategist: Synthesizing brief from connected product...' });

    try {
      const brief = await canvasService.autoFillMarketingBrief(productPayload);
      if (brief) {
        setFormData((prev) => ({
          ...prev,
          coreOfferSummary: brief.core_usp || prev.coreOfferSummary,
          targetAudiencePersona: {
            demographics: `${brief.target_persona?.gender || 'All'}, ${brief.target_persona?.age || '22-38'}`,
            geoTags: brief.target_persona?.geoTags || 'Tier-1 Metros',
            temperature: brief.target_persona?.temperature || 'Warm',
            painPoints: brief.pain_points || '',
            desires: brief.desires || '',
          },
          messagingStrategy: {
            angle: brief.marketing_angle || 'Problem-Agitate-Solve (PAS)',
          },
          creativeGuidelines: {
            callToAction: brief.cta_button || 'Shop Now',
            toneOfVoice: brief.tone_of_voice || 'Luxury / Premium',
          },
          targetKpi: {
            targetCpa: brief.target_kpi?.targetCpa || 350,
            targetRoas: brief.target_kpi?.targetRoas || 3.2,
          },
        }));
        setStatusMessage({ type: 'success', text: 'Brief auto-populated with AI marketing strategy!' });
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: `Auto-fill error: ${err.message}` });
    } finally {
      setIsAutoFilling(false);
    }
  };

  // Sync Brief to All Funnels in this Business Unit
  const slugify = (t) =>
    String(t || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const handleSyncToFunnels = () => {
    onSyncBriefToFunnels?.(node.id, formData);
    setStatusMessage({ type: 'success', text: 'Pushed brief strategy to all downstream funnels!' });
  };

  // Dynamic Funnels Array Management for ad_channel
  const funnelsList =
    formData.funnels && formData.funnels.length > 0
      ? formData.funnels
      : [
          {
            funnel_id: 'funnel_1',
            name: 'Primary Funnel Stage',
            funnel_prompt_box: 'Diwali special flat 30% off on winter kits, ends midnight. Drive immediate conversions.',
            classifiedStage: 'BoFU',
            optimizationEvent: 'Purchase',
            budgetPercent: 100,
            budget_split: 100,
          },
        ];

  const handleNormalizeBudgetSplits = () => {
    if (funnelsList.length === 1) {
      handleUpdateFunnel(0, 'budget_split', 100);
      handleUpdateFunnel(0, 'budgetPercent', 100);
      setStatusMessage({ type: 'success', text: 'Single stage budget allocated to 100%.' });
      return;
    }
    if (funnelsList.length === 3) {
      const splits = [60, 20, 20];
      const updated = funnelsList.map((f, i) => ({
        ...f,
        budget_split: splits[i] || 20,
        budgetPercent: splits[i] || 20,
      }));
      handleFieldChange('funnels', updated);
      setStatusMessage({ type: 'success', text: 'Auto-balanced splits to 60/20/20 standard!' });
      return;
    }
    const even = Math.floor(100 / funnelsList.length);
    const rem = 100 - even * funnelsList.length;
    const updated = funnelsList.map((f, i) => {
      const val = i === 0 ? even + rem : even;
      return { ...f, budget_split: val, budgetPercent: val };
    });
    handleFieldChange('funnels', updated);
    setStatusMessage({ type: 'success', text: `Auto-balanced funnel budget splits to sum to 100%!` });
  };

  const handleMatchTabsToFunnels = () => {
    // Find active worksheet tabs
    const activeTabs = [];
    (formData.sheets || []).forEach((s) => {
      (s.tabs || []).forEach((t) => {
        if (t.selected !== false && t.isSelected !== false) {
          activeTabs.push({ sheetName: s.sheetName, ...t });
        }
      });
    });

    if (activeTabs.length === 0) {
      setStatusMessage({ type: 'error', text: 'No active worksheet tabs selected to match.' });
      return;
    }

    // Match best tab to funnels
    const primaryTab = activeTabs.find((t) => t.name?.toLowerCase().includes('glow') || t.name?.toLowerCase().includes('festive')) || activeTabs[0];
    setStatusMessage({
      type: 'success',
      text: `Matched active tab "${primaryTab.name}" to connected Meta Ads funnels!`,
    });
  };
  void handleNormalizeBudgetSplits;
  void handleMatchTabsToFunnels;

  const handleAddFunnelStage = () => {
    const current = [...funnelsList];
    const newIdx = current.length + 1;
    const stageType = newIdx === 1 ? 'ToFU' : newIdx === 2 ? 'MoFU' : 'BoFU';
    const newFunnel = {
      funnel_id: `funnel_${Date.now()}`,
      name: `Funnel Stage #${newIdx}`,
      funnel_prompt_box: `Promote featured catalog to relevant audiences with compelling value hooks.`,
      classifiedStage: stageType,
      stage_type: stageType,
      optimizationEvent: newIdx === 1 ? 'LandingPageViews' : newIdx === 2 ? 'AddToCart' : 'Purchase',
      budgetPercent: 20,
      budget_split: 20,
      audience_type: stageType === 'ToFU' ? 'Broad / Advantage+' : stageType === 'MoFU' ? 'Custom Audience (Engagers / Visitors)' : 'High-Intent Retargeting (Cart Abandoners 14D)',
      exclude_purchasers: stageType === 'ToFU',
      guardrail_min_roas: 1.2,
      guardrail_spend_limit: 3000,
    };
    handleFieldChange('funnels', [...current, newFunnel]);
    setStatusMessage({ type: 'info', text: `Added Funnel Stage #${newIdx} (${stageType}) to channel.` });
  };

  const handleDeleteFunnelStage = (fIdx) => {
    if (funnelsList.length <= 1) {
      setStatusMessage({ type: 'error', text: 'At least one funnel stage must remain in the ad channel.' });
      return;
    }
    const updated = funnelsList.filter((_, i) => i !== fIdx);
    if (updated.length === 1) {
      updated[0] = { ...updated[0], budget_split: 100, budgetPercent: 100 };
    }
    handleFieldChange('funnels', updated);
    setStatusMessage({ type: 'info', text: 'Deleted funnel stage.' });
  };

  const handleUpdateFunnel = (fIdx, field, val) => {
    const updated = [...funnelsList];
    updated[fIdx] = { ...updated[fIdx], [field]: val };
    handleFieldChange('funnels', updated);
  };

  const handleAccountChange = (val) => {
    if (!val) return;
    const cleanAccountId = String(val).startsWith('act_') ? String(val) : `act_${val}`;
    const rawNumericId = cleanAccountId.replace(/^act_/, '');

    const selectedAcc = (mcpStatus.accounts || []).find((a) => {
      const aClean = String(a.id || '').startsWith('act_') ? a.id : `act_${a.account_id || a.id}`;
      return aClean === cleanAccountId || a.id === val || String(a.account_id) === rawNumericId;
    }) || { id: cleanAccountId, account_id: rawNumericId, name: `Account ${rawNumericId}`, currency: 'INR' };

    const accName = selectedAcc.name || `Account ${rawNumericId}`;
    const accCurrency = selectedAcc.currency || formData.currency || 'INR';

    const updatedNodeData = {
      ...formData,
      label: `Meta Ads: ${accName}`,
      title: `Meta Ads: ${accName}`,
      ad_account_id: cleanAccountId,
      adAccountId: cleanAccountId,
      account_id: rawNumericId,
      accountId: rawNumericId,
      account_name: accName,
      accountName: `${accName} (${cleanAccountId})`,
      currency: accCurrency,
      selected_account_label: `${accName} (${cleanAccountId}, ${accCurrency})`,
      subtitle: `• ${formData.funnels?.[0]?.optimizationEvent || formData.funnels?.[0]?.pixel_event || 'Purchase'}`,
    };

    setFormData(updatedNodeData);
    onUpdateNode?.(node.id, updatedNodeData);
  };

  const handlePerformanceGoalChange = (newGoalKey) => {
    const goalDef = META_PERFORMANCE_GOAL_MAP[newGoalKey];
    if (!goalDef) return;

    const currentLoc = formData.conversion_location || formData.destination_type;
    const validLoc = goalDef.allowed_conversion_locations.includes(currentLoc)
      ? currentLoc
      : goalDef.default_conversion_location;
    const customEvent = goalDef.requires_pixel_or_event
      ? (formData.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE')
      : undefined;

    const updated = {
      ...formData,
      performance_goal_key: goalDef.key,
      performance_goal_label: goalDef.label,
      optimization_goal: goalDef.optimization_goal,
      billing_event: goalDef.billing_event,
      campaign_objective: goalDef.campaign_objective,
      conversion_location: validLoc,
      destination_type: validLoc,
      custom_event_type: customEvent,
      funnelEvent: goalDef.label,
      subtitle: `[${goalDef.campaign_objective}] • ${goalDef.optimization_goal}`,
    };

    if (Array.isArray(updated.funnels) && updated.funnels.length > 0) {
      updated.funnels = updated.funnels.map((f) => ({
        ...f,
        performance_goal_key: goalDef.key,
        optimization_goal: goalDef.optimization_goal,
        billing_event: goalDef.billing_event,
        campaign_objective: goalDef.campaign_objective,
        conversion_location: validLoc,
        destination_type: validLoc,
        custom_event_type: customEvent,
        optimizationEvent: customEvent || goalDef.optimization_goal,
        pixel_event: customEvent || f.pixel_event,
      }));
    }

    setFormData(updated);
    onUpdateNode?.(node.id, updated);
  };

  const handleConversionLocationChange = (newLoc) => {
    const updated = {
      ...formData,
      conversion_location: newLoc,
      destination_type: newLoc,
    };
    if (Array.isArray(updated.funnels)) {
      updated.funnels = updated.funnels.map((f) => ({
        ...f,
        conversion_location: newLoc,
        destination_type: newLoc,
      }));
    }
    setFormData(updated);
    onUpdateNode?.(node.id, updated);
  };

  const handleCustomEventTypeChange = (newEventType) => {
    const updated = {
      ...formData,
      custom_event_type: newEventType,
    };
    if (Array.isArray(updated.funnels)) {
      updated.funnels = updated.funnels.map((f) => ({
        ...f,
        custom_event_type: newEventType,
        optimizationEvent: newEventType,
        pixel_event: newEventType,
      }));
    }
    setFormData(updated);
    onUpdateNode?.(node.id, updated);
  };

  const handleAttributionSettingChange = (newKey) => {
    const resolvedKey = resolveAttributionKey(newKey);
    const spec = resolveAttributionSpec(resolvedKey);
    const updated = {
      ...formData,
      attributionSetting: resolvedKey,
      attribution_setting: resolvedKey,
      attribution_spec: spec,
    };
    if (Array.isArray(updated.funnels)) {
      updated.funnels = updated.funnels.map((f) => ({
        ...f,
        attributionSetting: f.attributionSetting || resolvedKey,
        attribution_setting: f.attribution_setting || resolvedKey,
        attribution_spec: f.attribution_spec || spec,
      }));
    }
    setFormData(updated);
    onUpdateNode?.(node.id, updated);
  };

  const handleSave = () => {
    let dataToSave = { ...formData };
    if (node.type === 'ad_channel') {
      const goalKey = resolvePerformanceGoalKey(dataToSave);
      const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
      const convLoc = dataToSave.conversion_location || dataToSave.destination_type || goalDef.default_conversion_location;
      const validConvLoc = goalDef.allowed_conversion_locations.includes(convLoc)
        ? convLoc
        : goalDef.default_conversion_location;
      const customEvent = goalDef.requires_pixel_or_event
        ? (dataToSave.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE')
        : undefined;

      const savedAttrKey = resolveAttributionKey(
        dataToSave.attributionSetting || dataToSave.attribution_setting || '7d_click_1d_view'
      );
      const savedAttrSpec = resolveAttributionSpec(
        Array.isArray(dataToSave.attribution_spec) && dataToSave.attribution_spec.length > 0
          ? dataToSave.attribution_spec
          : savedAttrKey
      );

      const rawAccountId =
        dataToSave.ad_account_id ||
        dataToSave.adAccountId ||
        dataToSave.account_id ||
        dataToSave.accountId ||
        mcpStatus.accounts?.[0]?.id ||
        'act_1405197426806546';
      const cleanAccountId = String(rawAccountId).startsWith('act_') ? String(rawAccountId) : `act_${rawAccountId}`;
      const rawNumericId = cleanAccountId.replace(/^act_/, '');
      const accName = dataToSave.account_name || dataToSave.accountName || `Meta Ads (${cleanAccountId})`;

      const resolvedMetaParams = {
        campaign_objective: goalDef.campaign_objective,
        optimization_goal: goalDef.optimization_goal,
        destination_type: validConvLoc,
        conversion_location: validConvLoc,
        billing_event: goalDef.billing_event,
        promoted_object: goalDef.requires_pixel_or_event
          ? {
              pixel_id: dataToSave.pixel_id || dataToSave.pixelId || '123456789012345',
              custom_event_type: customEvent || 'PURCHASE',
            }
          : undefined,
        attribution_setting: savedAttrKey,
        attribution_spec: savedAttrSpec,
      };

      dataToSave = {
        ...dataToSave,
        account_id: cleanAccountId,
        ad_account_id: cleanAccountId,
        adAccountId: cleanAccountId,
        raw_account_id: rawNumericId,
        account_name: accName,
        accountName: accName,
        performance_goal_key: goalDef.key,
        performance_goal_label: goalDef.label,
        optimization_goal: goalDef.optimization_goal,
        billing_event: goalDef.billing_event,
        campaign_objective: goalDef.campaign_objective,
        conversion_location: validConvLoc,
        destination_type: validConvLoc,
        custom_event_type: customEvent,
        promoted_object: resolvedMetaParams.promoted_object,
        resolved_meta_params: resolvedMetaParams,
        attributionSetting: savedAttrKey,
        attribution_setting: savedAttrKey,
        attribution_spec: savedAttrSpec,
        funnelEvent: goalDef.label,
        subtitle: `[${goalDef.campaign_objective}] • ${goalDef.optimization_goal}`,
      };

      if (Array.isArray(dataToSave.funnels) && dataToSave.funnels.length > 0) {
        dataToSave.funnels = dataToSave.funnels.map((f) => ({
          ...f,
          performance_goal_key: goalDef.key,
          optimization_goal: goalDef.optimization_goal,
          billing_event: goalDef.billing_event,
          campaign_objective: goalDef.campaign_objective,
          conversion_location: validConvLoc,
          destination_type: validConvLoc,
          custom_event_type: customEvent,
          optimizationEvent: customEvent || goalDef.optimization_goal,
          attributionSetting: f.attributionSetting || f.attribution_setting || savedAttrKey,
          attribution_setting: f.attribution_setting || f.attributionSetting || savedAttrKey,
          attribution_spec: resolveAttributionSpec(f.attribution_spec || f.attributionSetting || f.attribution_setting || savedAttrSpec),
        }));
      }
    } else if (node.type === 'data_warehouse') {
      const topSheet = (dataToSave.sheets || [])[0];
      const spreadsheetId = extractSpreadsheetId(topSheet?.sheetUrl || topSheet?.id || dataToSave.spreadsheet_id || dataToSave.sheetUrl || '');

      const allWorksheets = [];
      (dataToSave.sheets || []).forEach((s) => {
        (s.tabs || []).forEach((t) => {
          allWorksheets.push({
            gid: t.gid || t.sheetId || '',
            sheetId: t.gid || t.sheetId || '',
            title: t.name || t.tabName || t.title,
            name: t.name || t.tabName || t.title,
            is_selected: t.selected !== false && t.isActive !== false,
            selected: t.selected !== false && t.isActive !== false,
            isActive: t.selected !== false && t.isActive !== false,
            start_row: t.start_row || 2,
            end_row: t.end_row || (t.rowCount ? t.rowCount + 1 : ''),
            ad_name_column: t.ad_name_column || '',
            column_mapping: t.column_mapping || {},
            column_headers: t.columns || t.columnHeaders || [],
            columns: t.columns || t.columnHeaders || [],
            rowCount: t.rowCount || t.rows?.length || 0,
            rows: t.rows || [],
            tab_description_note: t.tab_description_note || t.descriptionNote || '',
          });
        });
      });

      dataToSave = {
        ...dataToSave,
        spreadsheet_id: spreadsheetId,
        spreadsheetId: spreadsheetId,
        worksheets: allWorksheets,
      };
    }
    onSaveNode?.(node.id, dataToSave);
    onClose?.();
  };

  // Reconnect Meta OAuth Popup via official MCP OAuth URL
  const handleReconnectMeta = async () => {
    try {
      const data = await mcpService.getOAuthUrl('default');
      if (data?.oauthUrl) {
        window.open(data.oauthUrl, 'MetaMcpOAuthPopup', 'width=640,height=740');
      }
    } catch (err) {
      alert('Failed to start Meta OAuth: ' + (err.response?.data?.error || err.message));
    }
  };

  if (!isOpen || !node) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 0,
        width: 500,
        backgroundColor: '#ffffff',
        borderLeft: '1px solid #e2e8f0',
        boxShadow: '-10px 0 30px rgba(15, 23, 42, 0.08)',
        zIndex: 90,
        display: 'flex',
        flexDirection: 'column',
        userSelect: 'none',
      }}
    >
      {/* Drawer Header (Exact Match to Reference Design) */}
      <div
        style={{
          padding: '16px 20px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
            }}
          >
            {meta.icon}
          </div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>{meta.title}</div>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#3b82f6', letterSpacing: '0.04em' }}>
              {meta.category}
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          style={{
            width: 28,
            height: 28,
            borderRadius: 6,
            border: 'none',
            backgroundColor: 'transparent',
            color: '#94a3b8',
            fontSize: 16,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ✕
        </button>
      </div>

      {/* Status Alert Banner */}
      {statusMessage && (
        <div
          style={{
            padding: '8px 16px',
            fontSize: 11.5,
            fontWeight: 600,
            backgroundColor:
              statusMessage.type === 'error'
                ? '#fef2f2'
                : statusMessage.type === 'success'
                ? '#ecfdf5'
                : '#eff6ff',
            color:
              statusMessage.type === 'error'
                ? '#dc2626'
                : statusMessage.type === 'success'
                ? '#059669'
                : '#2563eb',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Drawer Scrollable Content */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        {/* Lineage Banner */}
        {(() => {
          const isBU = node.type === 'business_unit';
          const isRootBU =
            isBU &&
            (!parentNode ||
              parentNode.type !== 'business_unit' ||
              parentNode.type === 'start_context' ||
              parentTitle === 'check' ||
              parentNode.id === 'root_1');
          const connectedChildCount = allNodes.filter(
            (n) => (n.businessUnitId === node.id || n.data?.businessUnitId === node.id) && n.id !== node.id
          ).length;

          return (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                border: isRootBU ? '1px solid #a7f3d0' : '1px solid #dbeafe',
                backgroundColor: isRootBU ? '#f0fdf4' : '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
              }}
            >
              <span style={{ color: '#475569', fontWeight: 500 }}>Lineage:</span>
              <span
                style={{
                  color: isRootBU ? '#047857' : '#2563eb',
                  fontWeight: 600,
                  backgroundColor: isRootBU ? '#ecfdf5' : '#eff6ff',
                  border: isRootBU ? '1px solid #a7f3d0' : '1px solid #bfdbfe',
                  padding: '3px 8px',
                  borderRadius: 6,
                }}
              >
                {isRootBU
                  ? `Root Organization Container • ${connectedChildCount} Connected Nodes`
                  : `← Connected from ${parentTitle}`}
              </span>
            </div>
          );
        })()}

        {/* 1. DATA WAREHOUSE CONFIGURATION */}
        {node.type === 'data_warehouse' && (() => {
          const getSheetSourceType = (sheet) => {
            if (sheet.sourceType) return sheet.sourceType;
            if (sheet.sheetUrl?.startsWith('Local File:')) return 'excel';
            if (sheet.isOauth || sheet.authType === 'oauth') return 'gdrive_oauth';
            return 'gsheets';
          };

          const allRealSheets = (formData.sheets || []).filter((s) => !isDummySheet(s));
          const visibleSheets = allRealSheets.filter((s) => getSheetSourceType(s) === activeSubTab);
          void visibleSheets;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Sub-tabs: 3-Segmented Switcher (grid-cols-3) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  borderRadius: 8,
                  backgroundColor: '#f1f5f9',
                  padding: 3,
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveSubTab('excel')}
                  style={{
                    padding: '7px 4px',
                    borderRadius: 6,
                    border: 'none',
                    backgroundColor: activeSubTab === 'excel' ? '#ffffff' : 'transparent',
                    color: activeSubTab === 'excel' ? '#0f172a' : '#64748b',
                    boxShadow: activeSubTab === 'excel' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                  }}
                >
                  📄 Excel / CSV File
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('gsheets')}
                  style={{
                    padding: '7px 4px',
                    borderRadius: 6,
                    border: 'none',
                    backgroundColor: activeSubTab === 'gsheets' ? '#ffffff' : 'transparent',
                    color: activeSubTab === 'gsheets' ? '#0f172a' : '#64748b',
                    boxShadow: activeSubTab === 'gsheets' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ☁️ Google Sheets URL
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('gdrive_oauth')}
                  style={{
                    padding: '7px 4px',
                    borderRadius: 6,
                    border: 'none',
                    backgroundColor: activeSubTab === 'gdrive_oauth' ? '#ffffff' : 'transparent',
                    color: activeSubTab === 'gdrive_oauth' ? '#0f172a' : '#64748b',
                    boxShadow: activeSubTab === 'gdrive_oauth' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'center',
                    whiteSpace: 'nowrap',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                  }}
                >
                  <span>🔐 Google Drive OAuth</span>
                  <span style={{ fontSize: 9 }}>{googleAuthStatus.connected ? '🟢' : '🔒'}</span>
                </button>
              </div>

              {/* Tab 1: File Upload Box */}
              {activeSubTab === 'excel' && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 12,
                    border: '2px dashed #cbd5e1',
                    backgroundColor: '#f8fafc',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 24, marginBottom: 4 }}>📊</div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                    Upload Excel (.xlsx, .xls) or CSV File
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 2, marginBottom: 10 }}>
                    Real parser extracts all worksheet tabs, column headers, and drive media links.
                  </div>
                  <label
                    style={{
                      display: 'inline-block',
                      padding: '8px 16px',
                      borderRadius: 8,
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isParsingSheet ? 'Parsing File...' : 'Choose Spreadsheet File'}
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              )}

              {/* Tab 2: Google Sheets Connector */}
              {activeSubTab === 'gsheets' && (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                      Google Sheets Share URL (Multi-Tab Zero-OAuth Ingestion):
                    </label>
                    <p style={{ fontSize: 10.5, color: '#64748b', marginTop: 2 }}>
                      Connect any Google Sheet containing campaign rows and Google Drive creative links.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      placeholder="https://docs.google.com/spreadsheets/d/1.../edit?usp=sharing"
                      value={newSheetUrl}
                      onChange={(e) => setNewSheetUrl(e.target.value)}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        fontSize: 11.5,
                      }}
                    />
                    <button
                      onClick={handleConnectSheetUrl}
                      disabled={isParsingSheet}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: 'none',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: isParsingSheet ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {isParsingSheet ? '⚡ Scanning Tabs...' : '⚡ Connect & Scan Worksheet Tabs'}
                    </button>
                  </div>
                  <div style={{ fontSize: 10.5, color: '#047857', backgroundColor: '#ecfdf5', padding: '6px 10px', borderRadius: 6, border: '1px solid #a7f3d0' }}>
                    💡 <strong>Tip:</strong> In Google Sheets, click <em>Share → General access → Anyone with the link (Viewer)</em> for zero-OAuth instant sync.
                  </div>
                </div>
              )}

              {/* Tab 3: Google Drive OAuth Section */}
              {activeSubTab === 'gdrive_oauth' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {!googleAuthStatus.connected ? (
                    /* When NOT Connected: Clean bordered/dashed card matching dropzone style */
                    <div
                      style={{
                        padding: '22px 18px',
                        borderRadius: 12,
                        border: '2px dashed #cbd5e1',
                        backgroundColor: '#f8fafc',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 28 }}>🔐</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                        Connect Google Drive & Private Sheets (OAuth 2.0)
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b', maxWidth: 380, lineHeight: 1.4 }}>
                        Required only when your uploaded Excel/CSV or Google Sheets contain private Google Drive creative links or restricted spreadsheets.
                      </div>
                      <button
                        type="button"
                        onClick={handleConnectGoogle}
                        disabled={isConnectingGoogle}
                        style={{
                          marginTop: 4,
                          padding: '9px 18px',
                          borderRadius: 8,
                          backgroundColor: '#2563eb',
                          color: '#ffffff',
                          fontSize: 12,
                          fontWeight: 600,
                          border: 'none',
                          cursor: isConnectingGoogle ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          boxShadow: '0 1px 3px rgba(37,99,235,0.2)',
                        }}
                      >
                        {isConnectingGoogle ? 'Connecting...' : '🔐 Connect Google Account'}
                      </button>
                      <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 4 }}>
                        Read-only access (<code>drive.readonly</code>, <code>spreadsheets.readonly</code>) • Tokens encrypted with AES-256-GCM
                      </div>
                    </div>
                  ) : (
                    /* When Connected: Connected Account Card + Creative Access Summary */
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {/* Connected Account Card */}
                      <div
                        style={{
                          padding: '14px 16px',
                          borderRadius: 12,
                          border: '1px solid #a7f3d0',
                          backgroundColor: '#ecfdf5',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ fontSize: 20 }}>🟢</div>
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#065f46' }}>
                              Google Drive Connected
                            </div>
                            <div style={{ fontSize: 11, color: '#047857' }}>
                              {googleAuthStatus.googleEmail || 'Authorized Account'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleDisconnectGoogle}
                          style={{
                            padding: '5px 10px',
                            borderRadius: 6,
                            border: '1px solid #fecaca',
                            backgroundColor: '#ffffff',
                            color: '#dc2626',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Disconnect
                        </button>
                      </div>

                      {/* Private Creative & Sheet Access Summary */}
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#0f172a' }}>
                          Private Creative & Sheet Access Summary
                        </div>
                        <p style={{ fontSize: 11, color: '#64748b', margin: 0 }}>
                          {(() => {
                            const totalUnlocked = (formData.sheets || []).reduce((acc, s) => {
                              return (
                                acc +
                                (s.tabs || []).reduce(
                                  (tabSum, t) => tabSum + (t.driveValidation?.oauthCount || 0),
                                  0
                                )
                              );
                            }, 0);
                            return totalUnlocked > 0
                              ? `✓ ${totalUnlocked} Private Drive Creatives unlocked & proxied for Meta Ads`
                              : 'All loaded sheets & creative assets have authorized read access.';
                          })()}
                        </p>
                        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                          <button
                            type="button"
                            onClick={() => handleRecheckLinks()}
                            disabled={isRecheckingLinks}
                            style={{
                              padding: '6px 12px',
                              borderRadius: 6,
                              backgroundColor: '#4338ca',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 600,
                              border: 'none',
                              cursor: isRecheckingLinks ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 5,
                            }}
                          >
                            {isRecheckingLinks ? 'Re-Validating...' : '🔄 Re-Validate All Sheet Drive Links'}
                          </button>
                        </div>
                      </div>

                      {/* Quick Connect Private Sheet Input */}
                      <div
                        style={{
                          padding: '12px 14px',
                          borderRadius: 10,
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                          Connect Private Google Sheet URL (via OAuth):
                        </label>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="text"
                            placeholder="https://docs.google.com/spreadsheets/d/..."
                            value={newSheetUrl}
                            onChange={(e) => setNewSheetUrl(e.target.value)}
                            style={{
                              flex: 1,
                              padding: '7px 9px',
                              borderRadius: 6,
                              border: '1px solid #cbd5e1',
                              fontSize: 11,
                            }}
                          />
                          <button
                            type="button"
                            onClick={handleConnectSheetUrl}
                            disabled={isParsingSheet}
                            style={{
                              padding: '7px 12px',
                              borderRadius: 6,
                              border: 'none',
                              backgroundColor: '#2563eb',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: isParsingSheet ? 'not-allowed' : 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {isParsingSheet ? 'Scanning...' : '⚡ Scan Sheet'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Connected Spreadsheets Header & Multi-Sheet List */}
              {allRealSheets.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, marginBottom: 2 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a' }}>
                      📚 Attached Spreadsheets ({allRealSheets.length})
                    </span>
                    {allRealSheets.length > 1 && (
                      <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, backgroundColor: '#eff6ff', color: '#2563eb', fontWeight: 600 }}>
                        Multi-Sheet Active
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSubTab('gsheets');
                      setTimeout(() => {
                        const inp = document.getElementById('new-sheet-url-input');
                        inp?.focus();
                      }, 100);
                    }}
                    style={{
                      fontSize: 10.5,
                      fontWeight: 600,
                      color: '#2563eb',
                      backgroundColor: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      borderRadius: 6,
                      padding: '3px 8px',
                      cursor: 'pointer',
                    }}
                  >
                    + Attach Another Sheet
                  </button>
                </div>
              )}

              {/* Connected Sheets & Multi-Tab List - Displays ALL attached sheets */}
              {allRealSheets.map((sheet, sIdx) => {
                const sheetKey = sheet.id || sheet.spreadsheetId || `sheet_${sIdx}`;
                const totalTabs = (sheet.tabs || []).length;
                const activeTabsCount = (sheet.tabs || []).filter((t) => t.selected !== false && t.isActive !== false).length;

                return (
                  <div
                    key={sheetKey}
                    style={{
                      padding: '14px',
                      borderRadius: 12,
                      border: '1px solid #e2e8f0',
                      backgroundColor: '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 6,
                            backgroundColor: '#eff6ff',
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#2563eb',
                          }}
                        >
                          • Sheet #{sIdx + 1}
                        </span>
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0f172a' }}>
                          {sheet.sheetName}
                        </span>
                        <span style={{ fontSize: 10, color: '#64748b' }}>
                          ({activeTabsCount}/{totalTabs} tabs active)
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => handleRecheckLinks(sheetKey)}
                          disabled={syncingSheetId === (sheet.id || sheet.sheetName || sIdx)}
                          title="Re-Sync & Validate Drive Media Links"
                          style={{
                            color: '#2563eb',
                            fontSize: 12,
                            padding: '2px 4px',
                            borderRadius: 4,
                            border: 'none',
                            backgroundColor: 'transparent',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-block',
                              animation:
                                syncingSheetId === (sheet.id || sheet.sheetName || sIdx)
                                  ? 'newton-spin 0.8s linear infinite'
                                  : 'none',
                            }}
                          >
                            🔄
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSheet(sheetKey)}
                          title="Delete Sheet"
                          style={{
                            color: '#ef4444',
                            fontSize: 13,
                            padding: '2px 4px',
                            borderRadius: 4,
                            border: 'none',
                            backgroundColor: 'transparent',
                            cursor: 'pointer',
                          }}
                        >
                          🗑
                        </button>
                      </div>
                    </div>

                    {/* Per-Tab Description Box */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#334155' }}>
                          Worksheets / Tabs & Description Notes for AI Routing:
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => handleSelectAllTabs(sheetKey, true)}
                            style={{
                              fontSize: 10,
                              color: '#2563eb',
                              backgroundColor: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: 600,
                              padding: 0,
                            }}
                          >
                            ✓ Select All
                          </button>
                          <span style={{ fontSize: 10, color: '#cbd5e1' }}>|</span>
                          <button
                            type="button"
                            onClick={() => handleSelectAllTabs(sheetKey, false)}
                            style={{
                              fontSize: 10,
                              color: '#64748b',
                              backgroundColor: 'transparent',
                              border: 'none',
                              cursor: 'pointer',
                              fontWeight: 600,
                              padding: 0,
                            }}
                          >
                            Deselect All
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {(sheet.tabs || []).map((tab, tIdx) => {
                          const isTabActive = tab.selected !== false && tab.isActive !== false;
                          return (
                            <div
                              key={tab.id || tIdx}
                              style={{
                                padding: '10px 12px',
                                borderRadius: 8,
                                backgroundColor: isTabActive ? '#ffffff' : '#f8fafc',
                                border: isTabActive ? '1.5px solid #10b981' : '1px dashed #cbd5e1',
                                opacity: isTabActive ? 1 : 0.65,
                                transition: 'all 0.2s ease',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <label
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: isTabActive ? '#0f172a' : '#64748b',
                                    cursor: 'pointer',
                                    userSelect: 'none',
                                  }}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isTabActive}
                                    onChange={() => handleToggleTab(sheetKey, tIdx)}
                                    style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#10b981' }}
                                  />
                                  📑 {tab.name || tab.tabName || tab.title}
                                </label>

                                <button
                                  type="button"
                                  onClick={() => handleToggleTab(sheetKey, tIdx)}
                                  title="Click to toggle Active / Excluded"
                                  style={{
                                    fontSize: 11,
                                    padding: '3px 10px',
                                    borderRadius: 6,
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    border: isTabActive ? '1px solid #a7f3d0' : '1px solid #cbd5e1',
                                    backgroundColor: isTabActive ? '#ecfdf5' : '#f1f5f9',
                                    color: isTabActive ? '#047857' : '#64748b',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 4,
                                  }}
                                >
                                  {isTabActive ? (
                                    <>
                                      <span style={{ color: '#10b981' }}>✓</span> Active • {tab.rowCount || tab.rows?.length || 0} rows
                                    </>
                                  ) : (
                                    <>
                                      <span>○</span> Excluded (Click to select)
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Column badges */}
                              {tab.columns && tab.columns.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                                  {tab.columns.slice(0, 6).map((col, cIdx) => (
                                    <span
                                      key={cIdx}
                                      style={{
                                        fontSize: 9.5,
                                        padding: '1px 5px',
                                        borderRadius: 4,
                                        backgroundColor: isTabActive ? '#f8fafc' : '#ffffff',
                                        border: '1px solid #e2e8f0',
                                        color: '#64748b',
                                      }}
                                    >
                                      {col}
                                    </span>
                                  ))}
                                  {tab.columns.length > 6 && (
                                    <span style={{ fontSize: 9.5, color: '#94a3b8', alignSelf: 'center' }}>
                                      +{tab.columns.length - 6} more
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* CRUCIAL: Per-Tab Context Box */}
                              <div style={{ marginTop: 8 }}>
                                <label style={{ fontSize: 10.5, color: '#475569', fontWeight: 600 }}>
                                  Description Note (AI reads this to semantically select this tab):
                                </label>
                                <textarea
                                  rows={2}
                                  value={tab.tab_description_note || tab.descriptionNote || ''}
                                  onChange={(e) => handleUpdateTabNote(sheetKey, tIdx, e.target.value)}
                                  placeholder="Describe what campaign/products are in this tab so AI can route it automatically..."
                                  style={{
                                    width: '100%',
                                    padding: '6px 8px',
                                    borderRadius: 6,
                                    border: '1px solid #cbd5e1',
                                    fontSize: 11,
                                    marginTop: 3,
                                    resize: 'none',
                                  }}
                                />
                              </div>

                              {/* Worksheet Row-Range Selector & Custom Column Mapping */}
                              {isTabActive && (
                                <div
                                  style={{
                                    marginTop: 8,
                                    padding: '10px',
                                    borderRadius: 8,
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{ fontSize: 11, fontWeight: 700, color: '#1e293b' }}>
                                      ⚙️ Row-Range & Ad Name Column Mapping:
                                    </span>
                                    <span style={{ fontSize: 10, color: '#64748b' }}>
                                      Row {tab.start_row || 2} to {tab.end_row || (tab.rowCount ? tab.rowCount + 1 : 'All')}
                                    </span>
                                  </div>

                                  {/* Row Range Inputs */}
                                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                    <div>
                                      <label style={{ fontSize: 10, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 2 }}>
                                        Start Row (Header = Row 1):
                                      </label>
                                      <input
                                        type="number"
                                        min={2}
                                        value={tab.start_row !== undefined ? tab.start_row : 2}
                                        onChange={(e) => handleUpdateTabField(sheetKey, tIdx, 'start_row', e.target.value ? parseInt(e.target.value, 10) : '')}
                                        placeholder="2"
                                        style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
                                      />
                                    </div>
                                    <div>
                                      <label style={{ fontSize: 10, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 2 }}>
                                        End Row (Blank = All rows):
                                      </label>
                                      <input
                                        type="number"
                                        min={2}
                                        value={tab.end_row !== undefined ? tab.end_row : ''}
                                        onChange={(e) => handleUpdateTabField(sheetKey, tIdx, 'end_row', e.target.value ? parseInt(e.target.value, 10) : '')}
                                        placeholder={tab.rowCount ? String(tab.rowCount + 1) : 'All'}
                                        style={{ width: '100%', padding: '5px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
                                      />
                                    </div>
                                  </div>

                                  {/* Ad Name Column Dropdown */}
                                  <div>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                                      <label style={{ fontSize: 10, fontWeight: 700, color: '#2563eb' }}>
                                        * Ad Name Column (Pick from Sheet Headers):
                                      </label>
                                      {tab.ad_name_column && (
                                        <span style={{ fontSize: 9.5, color: '#059669', fontWeight: 600 }}>
                                          ✓ Using "{tab.ad_name_column}"
                                        </span>
                                      )}
                                    </div>
                                    <select
                                      value={tab.ad_name_column || ''}
                                      onChange={(e) => handleUpdateTabField(sheetKey, tIdx, 'ad_name_column', e.target.value)}
                                      style={{
                                        width: '100%',
                                        padding: '6px 8px',
                                        borderRadius: 6,
                                        border: '1.5px solid #93c5fd',
                                        backgroundColor: '#eff6ff',
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: '#1e3a8a',
                                      }}
                                    >
                                      <option value="">-- Auto-Detect (Nomenclature / Title / First Column) --</option>
                                      {(tab.columns || tab.columnHeaders || []).map((col, cIdx) => (
                                        <option key={cIdx} value={col}>
                                          {col}
                                        </option>
                                      ))}
                                    </select>
                                    <div style={{ fontSize: 9.5, color: '#64748b', marginTop: 2 }}>
                                      Whichever column header is selected here or requested in chat prompt (e.g. "Nomenclature", "Ad_Name", "Creative_Code"), its cell value becomes the Meta Ad Name.
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* Tab Schema Mapping & Drive Validation Strip */}
                              {tab.driveValidation && tab.driveValidation.totalDriveLinks > 0 ? (
                                tab.driveValidation.allPublic ? (
                                  <div
                                    style={{
                                      marginTop: 6,
                                      padding: '6px 10px',
                                      backgroundColor: '#ecfdf5',
                                      border: '1px solid #a7f3d0',
                                      borderRadius: 6,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      fontSize: 10.5,
                                      color: '#065f46',
                                    }}
                                  >
                                    <span>
                                      🟢 <strong>{tab.rowCount || tab.itemCount || 0} Rows</strong> •{' '}
                                      {tab.driveValidation.publicCount}/{tab.driveValidation.totalDriveLinks} Drive Creative Links Public
                                    </span>
                                    <span style={{ fontSize: 9.5, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                                      ✓ Ready for Meta Ads
                                    </span>
                                  </div>
                                ) : tab.driveValidation.oauthCount > 0 && tab.driveValidation.privateCount === 0 ? (
                                  <div
                                    style={{
                                      marginTop: 6,
                                      padding: '6px 10px',
                                      backgroundColor: '#ecfdf5',
                                      border: '1px solid #a7f3d0',
                                      borderRadius: 6,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      fontSize: 10.5,
                                      color: '#065f46',
                                    }}
                                  >
                                    <span>
                                      🟢 <strong>{tab.driveValidation.totalDriveLinks} Drive Creative Links Ready</strong> ({tab.driveValidation.publicCount} Public, {tab.driveValidation.oauthCount} via Google OAuth Proxy)
                                    </span>
                                    <span style={{ fontSize: 9.5, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                                      ✓ Meta Ads Proxy Active
                                    </span>
                                  </div>
                                ) : !googleAuthStatus.connected ? (
                                  <div
                                    style={{
                                      marginTop: 6,
                                      padding: '6px 10px',
                                      backgroundColor: '#fffbeb',
                                      border: '1px solid #fde68a',
                                      borderRadius: 6,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      fontSize: 10.5,
                                      color: '#92400e',
                                    }}
                                  >
                                    <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                                      ⚠️ <strong>{tab.driveValidation.privateCount} Private Drive Link(s) need access</strong>
                                      {tab.driveValidation.privateRows?.length > 0 && (
                                        <span> (Rows: {tab.driveValidation.privateRows.join(', ')})</span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setActiveSubTab('gdrive_oauth')}
                                      style={{
                                        padding: '4px 10px',
                                        borderRadius: 5,
                                        backgroundColor: '#4338ca',
                                        color: '#ffffff',
                                        fontSize: 10,
                                        fontWeight: 600,
                                        border: 'none',
                                        cursor: 'pointer',
                                        whiteSpace: 'nowrap',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 4,
                                      }}
                                    >
                                      🔐 Authorize in Google Drive OAuth →
                                    </button>
                                  </div>
                                ) : (
                                  <div
                                    style={{
                                      marginTop: 6,
                                      padding: '6px 10px',
                                      backgroundColor: '#fffbeb',
                                      border: '1px solid #fde68a',
                                      borderRadius: 6,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      fontSize: 10.5,
                                      color: '#92400e',
                                    }}
                                  >
                                    <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                                      ⚠️ <strong>{tab.driveValidation.privateCount} Drive Link(s) Restricted</strong>
                                      {tab.driveValidation.oauthCount > 0 && (
                                        <span> ({tab.driveValidation.oauthCount} unlocked via OAuth)</span>
                                      )}
                                      {tab.driveValidation.privateRows?.length > 0 && (
                                        <span> — Rows: {tab.driveValidation.privateRows.join(', ')}</span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRecheckLinks(sheetKey)}
                                      disabled={isRecheckingLinks}
                                      style={{
                                        padding: '4px 9px',
                                        borderRadius: 5,
                                        backgroundColor: '#d97706',
                                        color: '#ffffff',
                                        fontSize: 10,
                                        fontWeight: 600,
                                        border: 'none',
                                        cursor: isRecheckingLinks ? 'not-allowed' : 'pointer',
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {isRecheckingLinks ? 'Checking...' : '🔄 Re-Check Links'}
                                    </button>
                                  </div>
                                )
                              ) : (
                                <div
                                  style={{
                                    marginTop: 6,
                                    padding: '5px 8px',
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: 4,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    fontSize: 10,
                                    color: '#64748b',
                                  }}
                                >
                                  <span>
                                    📊 <strong>{tab.rowCount || tab.itemCount || 0} Rows</strong>
                                    {tab.columns && tab.columns.length > 0 && (
                                      <span> • Columns: {tab.columns.slice(0, 5).join(', ')}</span>
                                    )}
                                  </span>
                                  <span style={{ color: '#64748b' }}>No Drive Links Detected</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {/* 2. BUSINESS UNIT CONFIGURATION */}
        {node.type === 'business_unit' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Brand / Subsidiary Name (`unit_name`)
              </label>
              <input
                type="text"
                value={formData.unitName || formData.unit_name || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  handleFieldChange('unitName', val);
                  handleFieldChange('unit_name', val);
                  handleFieldChange('label', val || 'Business Unit');
                  handleFieldChange('title', val || 'Business Unit');
                  onUpdateNode?.(node.id, {
                    ...formData,
                    unitName: val,
                    unit_name: val,
                    label: val || 'Business Unit',
                    title: val || 'Business Unit',
                  });
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Branch Type (`branch_type`)
                </label>
                <select
                  value={formData.branchType || formData.branch_type || 'D2C E-commerce'}
                  onChange={(e) => {
                    handleFieldChange('branchType', e.target.value);
                    handleFieldChange('branch_type', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="D2C E-commerce">D2C E-commerce</option>
                  <option value="B2B SaaS">B2B SaaS</option>
                  <option value="Local Franchise">Local Franchise</option>
                  <option value="Agency Client">Agency Client</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Currency</label>
                <select
                  value={formData.currency || 'INR'}
                  onChange={(e) => handleFieldChange('currency', e.target.value)}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Monthly Spend Cap (`monthly_spend_cap`)
              </label>
              <input
                type="number"
                value={formData.monthlyAdSpendCap || formData.monthly_spend_cap || 500000}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  handleFieldChange('monthlyAdSpendCap', val);
                  handleFieldChange('monthly_spend_cap', val);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            {/* Financial & Performance Guardrails */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Min ROAS Guardrail (`min_roas_guardrail`)
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="2.0"
                  value={
                    formData.min_roas_guardrail ??
                    formData.minRoasGuardrail ??
                    formData.approvalGuardrails?.minRoasAlert ??
                    1.5
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    handleFieldChange('min_roas_guardrail', val);
                    handleFieldChange('minRoasGuardrail', val);
                    handleNestedChange('approvalGuardrails', 'minRoasAlert', val);
                  }}
                  style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Max CPA Limit (`max_cpa_limit`) ({formData.currency || 'INR'})
                </label>
                <input
                  type="number"
                  placeholder="450"
                  value={
                    formData.max_cpa_limit ??
                    formData.maxCpaLimit ??
                    formData.approvalGuardrails?.maxCpaLimit ??
                    450
                  }
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    handleFieldChange('max_cpa_limit', val);
                    handleFieldChange('maxCpaLimit', val);
                    handleNestedChange('approvalGuardrails', 'maxCpaLimit', val);
                  }}
                  style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                />
              </div>
            </div>

            {/* Access Control & Alert Governance */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Assigned Media Buyer / Owner (`assigned_marketer`)
              </label>
              <input
                type="text"
                placeholder="abhishek@newton.ai"
                value={
                  formData.assigned_marketer ||
                  formData.assignedMarketer ||
                  formData.assignedTeamMembers ||
                  'abhishek@newton.ai'
                }
                onChange={(e) => {
                  handleFieldChange('assigned_marketer', e.target.value);
                  handleFieldChange('assignedMarketer', e.target.value);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div style={{ padding: '9px 12px', borderRadius: 8, backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 11.5, fontWeight: 600, color: '#334155' }}>
                <input
                  type="checkbox"
                  checked={formData.auto_alert_on_cap !== false && formData.autoAlertOnCap !== false}
                  onChange={(e) => {
                    handleFieldChange('auto_alert_on_cap', e.target.checked);
                    handleFieldChange('autoAlertOnCap', e.target.checked);
                  }}
                  style={{ marginTop: 2, accentColor: '#2563eb', cursor: 'pointer' }}
                />
                <span>Alert &amp; block new funnel pushes when Monthly Spend Cap is reached or ROAS drops below guardrail</span>
              </label>
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Brand Palette Hex Codes & Font Style
              </label>
              <input
                type="text"
                placeholder="#4F46E5, #10B981 | Inter / Sans"
                value={formData.brandGuidelines?.hexCodes || formData.brand_guidelines?.hexCodes || ''}
                onChange={(e) => handleNestedChange('brandGuidelines', 'hexCodes', e.target.value)}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Visual Tone Notes (`brand_guidelines`)
              </label>
              <textarea
                rows={2}
                value={formData.brandGuidelines?.visualTone || formData.brand_guidelines?.visualTone || ''}
                onChange={(e) => handleNestedChange('brandGuidelines', 'visualTone', e.target.value)}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            {/* Global Mobile App Store & SDK Configuration (Inherited by all child products) */}
            <div
              style={{
                marginTop: 6,
                padding: '12px 14px',
                borderRadius: 8,
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#166534', display: 'flex', alignItems: 'center', gap: 5 }}>
                  📱 Global Mobile App Store &amp; Meta SDK Routing
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: '#15803d',
                    backgroundColor: '#dcfce7',
                    border: '1px solid #86efac',
                    padding: '2px 7px',
                    borderRadius: 12,
                  }}
                >
                  Inherited by All Products
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 11, color: '#14532d', lineHeight: 1.4 }}>
                Configure global store download links and Meta App ID for this brand. Child product nodes automatically inherit these links as download fallbacks while keeping their own specific in-app deep links.
              </p>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#166534', display: 'block', marginBottom: 3 }}>
                  Global iOS App Store URL (`global_ios_app_store_url`)
                </label>
                <input
                  type="text"
                  placeholder="https://apps.apple.com/app/id647123991"
                  value={
                    formData.global_ios_app_store_url ||
                    formData.app_store_url ||
                    formData.appStoreUrl ||
                    ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    handleFieldChange('global_ios_app_store_url', val);
                    handleFieldChange('app_store_url', val);
                    onUpdateNode?.(node.id, {
                      ...formData,
                      global_ios_app_store_url: val,
                      app_store_url: val,
                    });
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 9px',
                    borderRadius: 6,
                    border: '1px solid #86efac',
                    backgroundColor: '#ffffff',
                    fontSize: 11.5,
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#166534', display: 'block', marginBottom: 3 }}>
                  Global Android Play Store URL (`global_android_play_store_url`)
                </label>
                <input
                  type="text"
                  placeholder="https://play.google.com/store/apps/details?id=in.auraluxe.wellness"
                  value={
                    formData.global_android_play_store_url ||
                    formData.play_store_url ||
                    formData.playStoreUrl ||
                    ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    handleFieldChange('global_android_play_store_url', val);
                    handleFieldChange('play_store_url', val);
                    onUpdateNode?.(node.id, {
                      ...formData,
                      global_android_play_store_url: val,
                      play_store_url: val,
                    });
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 9px',
                    borderRadius: 6,
                    border: '1px solid #86efac',
                    backgroundColor: '#ffffff',
                    fontSize: 11.5,
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#166534', display: 'block', marginBottom: 3 }}>
                  Meta App ID / SDK ID (`meta_app_id`)
                </label>
                <input
                  type="text"
                  placeholder="e.g. fb_app_9921820"
                  value={
                    formData.meta_app_id ||
                    formData.metaAppId ||
                    formData.sdk_id ||
                    ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    handleFieldChange('meta_app_id', val);
                    handleFieldChange('metaAppId', val);
                    handleFieldChange('sdk_id', val);
                    onUpdateNode?.(node.id, {
                      ...formData,
                      meta_app_id: val,
                      metaAppId: val,
                      sdk_id: val,
                    });
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 9px',
                    borderRadius: 6,
                    border: '1px solid #86efac',
                    backgroundColor: '#ffffff',
                    fontSize: 11.5,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. PRODUCT CONFIGURATION (Multi-Product Management with Dynamic Feature Mapping) */}
        {node.type === 'product' && (() => {
          const productsList = Array.isArray(formData.products) && formData.products.length > 0
            ? formData.products
            : [createDefaultProduct(1)];

          const parentBu =
            allNodes.find(
              (n) =>
                n.type === 'business_unit' &&
                (n.id === node.businessUnitId || n.id === node.data?.businessUnitId)
            ) ||
            (parentNode?.type === 'business_unit' ? parentNode : null);
          const parentBuName =
            parentBu?.data?.unitName ||
            parentBu?.data?.unit_name ||
            parentBu?.data?.title ||
            'Parent Business Unit';

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 12 }}>
              {/* Top Action Bar: Count & Primary "+ Add Product" Button */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  backgroundColor: '#f8fafc',
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                }}
              >
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                    Product Offerings ({productsList.length})
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    Configure distinct catalog products & dynamic feature-to-benefit mappings
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddProduct}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 12px',
                    borderRadius: 6,
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(37, 99, 235, 0.25)',
                    border: 'none',
                  }}
                >
                  <span style={{ fontSize: 13, lineHeight: 1 }}>+</span>
                  <span>Add Product</span>
                </button>
              </div>

              {/* Dynamic Accordion List of Products */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {productsList.map((prod, pIdx) => {
                  const isExpanded = expandedProductIds.has(prod.id);
                  const isScraping = scrapingProductIndex === pIdx;
                  const featureCount = (prod.features_to_benefits || []).filter(
                    (f) => f && (f.feature || f.benefit)
                  ).length;

                  return (
                    <div
                      key={prod.id || pIdx}
                      style={{
                        backgroundColor: '#ffffff',
                        borderRadius: 8,
                        border: isExpanded ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                        boxShadow: isExpanded ? '0 2px 8px rgba(37, 99, 235, 0.08)' : '0 1px 3px rgba(0,0,0,0.02)',
                        overflow: 'hidden',
                        transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
                      }}
                    >
                      {/* Product Accordion Header */}
                      <div
                        onClick={() => handleToggleProductExpand(prod.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '10px 12px',
                          backgroundColor: isExpanded ? '#eff6ff' : '#f8fafc',
                          borderBottom: isExpanded ? '1px solid #dbeafe' : 'none',
                          cursor: 'pointer',
                          userSelect: 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              color: '#2563eb',
                              backgroundColor: '#dbeafe',
                              padding: '2px 6px',
                              borderRadius: 4,
                              flexShrink: 0,
                            }}
                          >
                            #{pIdx + 1}
                          </span>

                          <span
                            style={{
                              fontSize: 12.5,
                              fontWeight: 700,
                              color: '#0f172a',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: 180,
                            }}
                          >
                            {prod.product_name || prod.productName || `Product #${pIdx + 1}`}
                          </span>

                          {prod.offer_price && (
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: '#047857',
                                backgroundColor: '#ecfdf5',
                                border: '1px solid #a7f3d0',
                                padding: '1px 6px',
                                borderRadius: 4,
                                flexShrink: 0,
                              }}
                            >
                              ₹{prod.offer_price}
                            </span>
                          )}

                          <span
                            style={{
                              fontSize: 10,
                              color: '#475569',
                              backgroundColor: '#f1f5f9',
                              padding: '1px 5px',
                              borderRadius: 4,
                              flexShrink: 0,
                            }}
                          >
                            {featureCount} Features
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProduct(pIdx);
                            }}
                            disabled={productsList.length <= 1}
                            title={productsList.length <= 1 ? 'At least one product required' : 'Delete Product'}
                            style={{
                              color: productsList.length <= 1 ? '#cbd5e1' : '#ef4444',
                              fontSize: 13,
                              padding: '3px 6px',
                              borderRadius: 4,
                              border: 'none',
                              backgroundColor: 'transparent',
                              cursor: productsList.length <= 1 ? 'not-allowed' : 'pointer',
                            }}
                          >
                            🗑
                          </button>

                          <span style={{ fontSize: 11, color: '#64748b', marginLeft: 4 }}>
                            {isExpanded ? '▲' : '▼'}
                          </span>
                        </div>
                      </div>

                      {/* Product Accordion Expanded Form */}
                      {isExpanded && (
                        <div style={{ padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                          {/* Platform Availability Checkboxes */}
                          <div
                            style={{
                              padding: '8px 10px',
                              backgroundColor: '#f8fafc',
                              borderRadius: 6,
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            <label style={{ fontSize: 10.5, fontWeight: 700, color: '#334155', display: 'block', marginBottom: 5 }}>
                              Platform Routing & Availability
                            </label>
                            <div style={{ display: 'flex', gap: 14 }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: '#1e293b', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={prod.is_web_enabled !== undefined ? Boolean(prod.is_web_enabled) : true}
                                  onChange={(e) => handleProductFieldChange(pIdx, 'is_web_enabled', e.target.checked)}
                                  style={{ width: 14, height: 14, cursor: 'pointer', accentColor: '#2563eb' }}
                                />
                                <span>🌐 Web (Browser)</span>
                              </label>

                              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: '#1e293b', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(prod.is_mobile_enabled)}
                                  onChange={(e) => handleProductFieldChange(pIdx, 'is_mobile_enabled', e.target.checked)}
                                  style={{ width: 14, height: 14, cursor: 'pointer', accentColor: '#7c3aed' }}
                                />
                                <span>📱 Mobile (App / M-Web)</span>
                              </label>
                            </div>
                          </div>

                          {/* Web Routing Config (if enabled) */}
                          {(prod.is_web_enabled !== undefined ? Boolean(prod.is_web_enabled) : true) && (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                                padding: '10px 12px',
                                backgroundColor: '#eff6ff',
                                borderRadius: 6,
                                border: '1px solid #bfdbfe',
                              }}
                            >
                              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#1d4ed8' }}>
                                🌐 Web Destination & Auto-Scraper
                              </div>
                              <div>
                                <label style={{ fontSize: 10.5, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                                  Web Landing Page URL (`web_landing_page_url`)
                                </label>
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  <input
                                    type="text"
                                    placeholder="https://brand.com/products/pro-item"
                                    value={prod.web_landing_page_url || ''}
                                    onChange={(e) => handleProductFieldChange(pIdx, 'web_landing_page_url', e.target.value)}
                                    style={{ flex: '1 1 180px', minWidth: 0, padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: 11 }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleScrapeForProduct(pIdx)}
                                    disabled={isScraping || !prod.web_landing_page_url}
                                    style={{
                                      padding: '6px 12px',
                                      borderRadius: 6,
                                      border: 'none',
                                      backgroundColor: (isScraping || !prod.web_landing_page_url) ? '#94a3b8' : '#4338ca',
                                      color: '#ffffff',
                                      fontSize: 10.5,
                                      fontWeight: 700,
                                      cursor: (isScraping || !prod.web_landing_page_url) ? 'not-allowed' : 'pointer',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {isScraping ? '⏳ Scraping...' : '⚡ Scrape & Auto-Fill'}
                                  </button>
                                </div>
                              </div>

                              <div>
                                <label style={{ fontSize: 10.5, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                                  Web Tracking Pixel ID (`web_tracking_pixel_id`)
                                </label>
                                <input
                                  type="text"
                                  placeholder="pixel_9921820491"
                                  value={prod.web_tracking_pixel_id || ''}
                                  onChange={(e) => handleProductFieldChange(pIdx, 'web_tracking_pixel_id', e.target.value)}
                                  style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: 11 }}
                                />
                              </div>
                            </div>
                          )}

                          {/* Mobile Routing Config (if enabled) */}
                          {Boolean(prod.is_mobile_enabled) && (
                            <div
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                                padding: '10px 12px',
                                backgroundColor: '#f5f3ff',
                                borderRadius: 6,
                                border: '1px solid #ddd6fe',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9' }}>
                                  📱 In-App Mobile Routing &amp; Deep Link
                                </div>
                                <span style={{ fontSize: 9.5, color: '#7c3aed', backgroundColor: '#ede9fe', padding: '1px 6px', borderRadius: 4, fontWeight: 600 }}>
                                  Item-Level Deep Linking
                                </span>
                              </div>

                              <div>
                                <label style={{ fontSize: 10.5, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 4 }}>
                                  Mobile Target Type
                                </label>
                                <select
                                  value={prod.mobile_target_type || 'In-App Deep Linking'}
                                  onChange={(e) => handleProductFieldChange(pIdx, 'mobile_target_type', e.target.value)}
                                  style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: 11 }}
                                >
                                  <option value="In-App Deep Linking">In-App Deep Linking (Direct Item Route)</option>
                                  <option value="Mobile App">Mobile App (General App Launch)</option>
                                  <option value="Mobile-Optimized Web">Mobile-Optimized Web</option>
                                </select>
                              </div>

                              <div>
                                <label style={{ fontSize: 10.5, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 3 }}>
                                  Product In-App Deep Link URL (`mobile_deep_link_url`)
                                </label>
                                <input
                                  type="text"
                                  placeholder="e.g. auraluxe://product/arctic-jacket or myapp://shop/sku-12"
                                  value={prod.mobile_deep_link_url || ''}
                                  onChange={(e) => handleProductFieldChange(pIdx, 'mobile_deep_link_url', e.target.value)}
                                  style={{ width: '100%', padding: '6px 8px', borderRadius: 5, border: '1px solid #c4b5fd', backgroundColor: '#ffffff', fontSize: 11 }}
                                />
                                <span style={{ fontSize: 9.5, color: '#64748b', marginTop: 2, display: 'block' }}>
                                  Existing app users are routed directly to this specific product screen inside your mobile app.
                                </span>
                              </div>

                              {/* Inherited Store Links Callout */}
                              <div
                                style={{
                                  padding: '8px 10px',
                                  borderRadius: 6,
                                  backgroundColor: '#f0fdf4',
                                  border: '1px solid #bbf7d0',
                                  fontSize: 10.5,
                                  color: '#166534',
                                  lineHeight: 1.4,
                                }}
                              >
                                <strong>ℹ️ Global Store Fallback:</strong> iOS App Store and Android Play Store links are configured at the parent Business Unit level (<strong>{parentBuName}</strong>). When new users without the app click this ad, Meta automatically falls back to your global store download destination.
                              </div>
                            </div>
                          )}

                          {/* Commercial Offering Fields */}
                          <div>
                            <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                              Product Title (`product_name`)
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. Aura Radiance Glow Elixir Kit"
                              value={prod.product_name || ''}
                              onChange={(e) => handleProductFieldChange(pIdx, 'product_name', e.target.value)}
                              style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 12 }}
                            />
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Category Format</label>
                              <select
                                value={prod.category_format || 'Physical Item'}
                                onChange={(e) => handleProductFieldChange(pIdx, 'category_format', e.target.value)}
                                style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              >
                                <option value="Physical Item">Physical Item</option>
                                <option value="Digital SaaS">Digital SaaS</option>
                                <option value="Service">Service</option>
                                <option value="Course/E-book">Course/E-book</option>
                              </select>
                            </div>

                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Seasonality</label>
                              <select
                                value={prod.seasonality || 'Evergreen'}
                                onChange={(e) => handleProductFieldChange(pIdx, 'seasonality', e.target.value)}
                                style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              >
                                <option value="Evergreen">Evergreen</option>
                                <option value="Seasonal / Time-Bound">Seasonal / Time-Bound</option>
                              </select>
                            </div>
                          </div>

                          {/* Pricing: Base Price, Offer Price, Target AOV */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Base Price (₹)</label>
                              <input
                                type="number"
                                placeholder="1999"
                                value={prod.base_price ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? '' : Number(e.target.value);
                                  handleProductFieldChange(pIdx, 'base_price', val);
                                }}
                                style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>

                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Offer Price (₹)</label>
                              <input
                                type="number"
                                placeholder="1399"
                                value={prod.offer_price ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? '' : Number(e.target.value);
                                  handleProductFieldChange(pIdx, 'offer_price', val);
                                }}
                                style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>

                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Target AOV (₹)</label>
                              <input
                                type="number"
                                placeholder="1899"
                                value={prod.target_aov ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value === '' ? '' : Number(e.target.value);
                                  handleProductFieldChange(pIdx, 'target_aov', val);
                                }}
                                style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>
                          </div>

                          <div>
                            <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                              Flagship Core USP (Single-line value proposition)
                            </label>
                            <textarea
                              rows={2}
                              placeholder="e.g. 100% natural cold-pressed kumkumadi oil with 24K gold flakes for radiant festive skin"
                              value={prod.core_usp || ''}
                              onChange={(e) => handleProductFieldChange(pIdx, 'core_usp', e.target.value)}
                              style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                            />
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                                Promo / Offer Code Tag (`promo_code`)
                              </label>
                              <input
                                type="text"
                                placeholder="FESTIVE30"
                                value={prod.promo_code || ''}
                                onChange={(e) => handleProductFieldChange(pIdx, 'promo_code', e.target.value)}
                                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>

                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                                Default Product Media URL (`default_media_url`)
                              </label>
                              <input
                                type="text"
                                placeholder="https://cdn.brand.com/images/product.jpg"
                                value={prod.default_media_url || ''}
                                onChange={(e) => handleProductFieldChange(pIdx, 'default_media_url', e.target.value)}
                                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>
                          </div>

                          {/* DYNAMIC Features-to-Benefits Array Editor (Strictly Scoped to Product #pIdx) */}
                          <div
                            style={{
                              padding: '10px 12px',
                              backgroundColor: '#f8fafc',
                              borderRadius: 8,
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                              <div>
                                <label style={{ fontSize: 11, fontWeight: 700, color: '#1e293b' }}>
                                  Features → Customer Benefits (`features_to_benefits`)
                                </label>
                                <span style={{ fontSize: 10, color: '#64748b', marginLeft: 6 }}>
                                  Scoped to Product #{pIdx + 1}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleAddFeaturePairForProduct(pIdx)}
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: 5,
                                  border: '1px solid #bfdbfe',
                                  backgroundColor: '#eff6ff',
                                  color: '#2563eb',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                + Add Feature
                              </button>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              {(prod.features_to_benefits || []).map((item, fIdx) => (
                                <div
                                  key={fIdx}
                                  style={{
                                    padding: '8px',
                                    borderRadius: 6,
                                    backgroundColor: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 5,
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <input
                                      type="text"
                                      placeholder="Technical Feature (e.g. Cold-Pressed Kumkumadi Tailam)"
                                      value={item.feature || ''}
                                      onChange={(e) => handleUpdateFeaturePairForProduct(pIdx, fIdx, 'feature', e.target.value)}
                                      style={{ flex: 1, padding: '5px 8px', borderRadius: 4, border: '1px solid #cbd5e1', fontSize: 11 }}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteFeaturePairForProduct(pIdx, fIdx)}
                                      title="Delete feature pair"
                                      style={{ color: '#ef4444', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', fontSize: 13 }}
                                    >
                                      🗑
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="Real-Life Customer Benefit (e.g. Visible golden festive glow in 7 nights)"
                                    value={item.benefit || ''}
                                    onChange={(e) => handleUpdateFeaturePairForProduct(pIdx, fIdx, 'benefit', e.target.value)}
                                    style={{ width: '100%', padding: '5px 8px', borderRadius: 4, border: '1px solid #cbd5e1', fontSize: 11 }}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Trust Rating & Guarantee */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Trust Rating Badge</label>
                              <input
                                type="text"
                                placeholder="4.9★ from 12,400+ shoppers"
                                value={prod.trust_badges?.ratingScore ?? prod.trust_rating_badge ?? ''}
                                onChange={(e) => handleProductNestedChange(pIdx, 'trust_badges', 'ratingScore', e.target.value)}
                                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>

                            <div>
                              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Risk Reversal / Guarantee</label>
                              <input
                                type="text"
                                placeholder="100% Satisfaction or Full Refund"
                                value={prod.trust_badges?.guarantee ?? prod.risk_reversal ?? ''}
                                onChange={(e) => handleProductNestedChange(pIdx, 'trust_badges', 'guarantee', e.target.value)}
                                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3, fontSize: 11.5 }}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* 4. MARKETING BRIEF CONFIGURATION */}
        {node.type === 'marketing_brief' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={handleAutoFillBrief}
                disabled={isAutoFilling}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid #bfdbfe',
                  backgroundColor: '#eff6ff',
                  color: '#2563eb',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {isAutoFilling ? '✨ Auto-Filling with AI...' : '✨ Auto-Fill with AI'}
              </button>
              <button
                onClick={handleSyncToFunnels}
                style={{
                  flex: 1,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#334155',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                ⚡ Sync to All Funnels
              </button>
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Core USP / Value Proposition (`core_usp`)
              </label>
              <textarea
                rows={2}
                value={formData.coreOfferSummary || formData.core_usp || ''}
                onChange={(e) => {
                  handleFieldChange('coreOfferSummary', e.target.value);
                  handleFieldChange('core_usp', e.target.value);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            {/* Target Audience & Buyer Persona */}
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Target Persona / Niche (`target_persona`)
              </label>
              <input
                type="text"
                placeholder="Women 22–40, Festive Skincare & Clean Beauty Shoppers"
                value={
                  formData.target_persona ||
                  formData.targetPersona ||
                  formData.targetAudiencePersona?.demographics ||
                  ''
                }
                onChange={(e) => {
                  handleFieldChange('target_persona', e.target.value);
                  handleFieldChange('targetPersona', e.target.value);
                  handleNestedChange('targetAudiencePersona', 'demographics', e.target.value);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Primary Pain Points to Agitate (`pain_points`)
              </label>
              <textarea
                rows={2}
                placeholder="Dull festive skin, harsh chemical serums, late delivery"
                value={
                  formData.pain_points ||
                  formData.painPoints ||
                  formData.targetAudiencePersona?.painPoints ||
                  ''
                }
                onChange={(e) => {
                  handleFieldChange('pain_points', e.target.value);
                  handleFieldChange('painPoints', e.target.value);
                  handleNestedChange('targetAudiencePersona', 'painPoints', e.target.value);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                Geographic &amp; Demographic Target (`target_geo`)
              </label>
              <input
                type="text"
                placeholder="India Tier-1 & Tier-2 Cities, Age 21–45"
                value={
                  formData.target_geo ||
                  formData.targetGeo ||
                  formData.targetAudiencePersona?.geoTags ||
                  ''
                }
                onChange={(e) => {
                  handleFieldChange('target_geo', e.target.value);
                  handleFieldChange('targetGeo', e.target.value);
                  handleNestedChange('targetAudiencePersona', 'geoTags', e.target.value);
                }}
                style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Marketing Angle</label>
                <select
                  value={formData.messagingStrategy?.angle || formData.marketing_angle || 'Problem-Agitate-Solve (PAS)'}
                  onChange={(e) => {
                    handleNestedChange('messagingStrategy', 'angle', e.target.value);
                    handleFieldChange('marketing_angle', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="Problem-Agitate-Solve (PAS)">Problem-Agitate-Solve (PAS)</option>
                  <option value="Social Proof / User Reviews">Social Proof / User Reviews</option>
                  <option value="Urgency / Scarcity / FOMO">Urgency / Scarcity / FOMO</option>
                  <option value="Curiosity Hook">Curiosity Hook</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Tone of Voice</label>
                <select
                  value={formData.creativeGuidelines?.toneOfVoice || formData.tone_of_voice || 'Luxury / Premium'}
                  onChange={(e) => {
                    handleNestedChange('creativeGuidelines', 'toneOfVoice', e.target.value);
                    handleFieldChange('tone_of_voice', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="Luxury / Premium">Luxury / Premium</option>
                  <option value="Bold & Direct">Bold & Direct</option>
                  <option value="Conversational / Empathetic">Conversational / Empathetic</option>
                  <option value="Playful / Witty">Playful / Witty</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>CTA Button (`cta_button`)</label>
                <select
                  value={formData.creativeGuidelines?.callToAction || formData.cta_button || 'Shop Now'}
                  onChange={(e) => {
                    handleNestedChange('creativeGuidelines', 'callToAction', e.target.value);
                    handleFieldChange('cta_button', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="Shop Now">Shop Now</option>
                  <option value="Sign Up Free">Sign Up Free</option>
                  <option value="Get Offer">Get Offer</option>
                  <option value="Learn More">Learn More</option>
                  <option value="Order Now">Order Now</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>Audience Temperature</label>
                <select
                  value={formData.targetAudiencePersona?.temperature || formData.audience_temperature || 'Full-Funnel (Auto-Adapt per Stage)'}
                  onChange={(e) => {
                    handleNestedChange('targetAudiencePersona', 'temperature', e.target.value);
                    handleFieldChange('audience_temperature', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="Full-Funnel (Auto-Adapt per Stage)">Full-Funnel (Auto-Adapt per Stage)</option>
                  <option value="Cold">Cold (Top of Funnel)</option>
                  <option value="Warm">Warm (Middle of Funnel)</option>
                  <option value="Hot">Hot (Bottom of Funnel)</option>
                </select>
              </div>
            </div>

            {/* Campaign Objective & Target KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Campaign Objective (`campaign_objective`)
                </label>
                <select
                  value={
                    formData.campaign_objective ||
                    formData.campaignObjective ||
                    formData.campaignObjectives?.objectiveType ||
                    'E-commerce Purchases'
                  }
                  onChange={(e) => {
                    handleFieldChange('campaign_objective', e.target.value);
                    handleFieldChange('campaignObjective', e.target.value);
                    handleNestedChange('campaignObjectives', 'objectiveType', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                >
                  <option value="E-commerce Purchases">E-commerce Purchases (Sales)</option>
                  <option value="Lead Generation">Lead Generation</option>
                  <option value="App Installs">App Installs</option>
                  <option value="Brand Awareness">Brand Awareness</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Target KPI Benchmark (`target_kpi`)
                </label>
                <input
                  type="text"
                  placeholder="Target ROAS > 2.8x | Max CPA < ₹350"
                  value={
                    formData.target_kpi ||
                    formData.targetKpiBenchmark ||
                    `Target ROAS > ${formData.campaignObjectives?.targetRoas || 2.8}x | Max CPA < ₹${formData.campaignObjectives?.maxCpa || 350}`
                  }
                  onChange={(e) => {
                    handleFieldChange('target_kpi', e.target.value);
                    handleFieldChange('targetKpiBenchmark', e.target.value);
                  }}
                  style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 3 }}
                />
              </div>
            </div>
          </div>
        )}

        {/* 5. AD CHANNEL WITH DYNAMIC FUNNELS ARRAY (`funnels[]`) */}
        {node.type === 'ad_channel' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 12 }}>
            {/* Meta Ad Account Binding */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
                  Select Meta Ad Account (`act_xxxx`)
                </label>
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    color: mcpStatus.connected ? '#10b981' : '#dc2626',
                    backgroundColor: mcpStatus.connected ? '#ecfdf5' : '#fef2f2',
                    padding: '2px 6px',
                    borderRadius: 999,
                  }}
                >
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      backgroundColor: mcpStatus.connected ? '#10b981' : '#dc2626',
                    }}
                  />
                  {mcpStatus.connected ? 'OAuth Connected' : 'Authorization Required'}
                </span>
              </div>

              {mcpStatus.accounts && mcpStatus.accounts.length > 0 ? (
                <select
                  value={
                    formData.ad_account_id ||
                    formData.adAccountId ||
                    (formData.account_id ? `act_${formData.account_id}` : '') ||
                    mcpStatus.accounts[0]?.id ||
                    ''
                  }
                  onChange={(e) => handleAccountChange(e.target.value)}
                  style={{ width: '100%', padding: '8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  {mcpStatus.accounts.map((acc, aIdx) => {
                    const optVal = acc.id?.startsWith('act_') ? acc.id : `act_${acc.account_id || acc.id}`;
                    return (
                      <option key={aIdx} value={optVal}>
                        {acc.name || 'Ad Account'} ({optVal}, {acc.currency || 'INR'})
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  type="text"
                  value={formData.ad_account_id || formData.adAccountId || 'act_1405197426806546'}
                  onChange={(e) => handleAccountChange(e.target.value)}
                  placeholder="act_xxxxxxxxxxxxxxx"
                  style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              )}
            </div>

            {/* 401 Reconnect Banner or Connect Prompt */}
            {!mcpStatus.connected && (
              <div
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: mcpStatus.error ? '1px solid #fecaca' : '1px solid #e2e8f0',
                  backgroundColor: mcpStatus.error ? '#fef2f2' : '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: mcpStatus.error ? '#dc2626' : '#334155' }}>
                  {mcpStatus.error
                    ? '⚠️ Meta MCP Authorization Rejected (HTTP 401). Ensure your Meta account has ads_read and ads_management permissions on this Ad Account.'
                    : 'ℹ️ Meta MCP is not connected. Authenticate to unlock automated campaign sync and live analytics.'}
                </div>
                <button
                  onClick={handleReconnectMeta}
                  style={{
                    padding: '7px 12px',
                    borderRadius: 6,
                    border: 'none',
                    backgroundColor: mcpStatus.error ? '#dc2626' : '#2563eb',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    alignSelf: 'flex-start',
                  }}
                >
                  {mcpStatus.error ? '🔄 Reconnect Meta Account' : '🔗 Connect Meta Account'}
                </button>
              </div>
            )}

            {/* META AD SET PERFORMANCE GOAL & CONVERSION ROUTING (ODAX v21.0) */}
            {(() => {
              const currentGoalKey = resolvePerformanceGoalKey(formData);
              const currentGoalDef = META_PERFORMANCE_GOAL_MAP[currentGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
              const currentConvLoc = formData.conversion_location || formData.destination_type || currentGoalDef.default_conversion_location;
              const currentCustomEvent = formData.custom_event_type || currentGoalDef.default_custom_event_type || 'PURCHASE';

              return (
                <div
                  style={{
                    padding: '14px',
                    borderRadius: 12,
                    border: '1px solid #c7d2fe',
                    backgroundColor: '#f5f3ff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 14 }}>🎯</span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#3730a3' }}>
                        Meta Ad Set Performance Goal & Conversion Routing (ODAX v21.0)
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: 999,
                        backgroundColor: '#ede9fe',
                        color: '#6d28d9',
                        border: '1px solid #ddd6fe',
                      }}
                    >
                      ODAX v21.0
                    </span>
                  </div>

                  {/* Primary Performance Goal Dropdown */}
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#4338ca', display: 'block', marginBottom: 4 }}>
                      Primary Performance Goal
                    </label>
                    <select
                      value={currentGoalKey}
                      onChange={(e) => handlePerformanceGoalChange(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: '1px solid #a5b4fc',
                        backgroundColor: '#ffffff',
                        fontSize: 12,
                        fontWeight: 600,
                        color: '#1e1b4b',
                      }}
                    >
                      {Object.values(META_PERFORMANCE_GOAL_MAP).map((goal) => (
                        <option key={goal.key} value={goal.key}>
                          {goal.label}
                        </option>
                      ))}
                    </select>
                    <div style={{ fontSize: 10.5, color: '#6366f1', marginTop: 4 }}>
                      API Goal: <strong>{currentGoalDef.optimization_goal}</strong> • Billing: <strong>{currentGoalDef.billing_event}</strong>
                    </div>
                  </div>

                  {/* Dynamic Conversion Location Button Pills (destination_type) */}
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#4338ca', display: 'block', marginBottom: 6 }}>
                      Conversion Location (<code>destination_type</code>)
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {currentGoalDef.allowed_conversion_locations.map((locKey) => {
                        const isSelected = currentConvLoc === locKey;
                        const locLabel = CONVERSION_LOCATION_LABELS[locKey] || locKey;
                        return (
                          <button
                            key={locKey}
                            type="button"
                            onClick={() => handleConversionLocationChange(locKey)}
                            style={{
                              padding: '6px 12px',
                              borderRadius: 20,
                              fontSize: 11,
                              fontWeight: isSelected ? 700 : 500,
                              border: isSelected ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                              backgroundColor: isSelected ? '#4f46e5' : '#ffffff',
                              color: isSelected ? '#ffffff' : '#475569',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                              boxShadow: isSelected ? '0 1px 3px rgba(79, 70, 229, 0.3)' : 'none',
                            }}
                          >
                            {locLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Smart Read-Only Badge */}
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      backgroundColor: '#eef2ff',
                      border: '1px solid #c7d2fe',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 11,
                      color: '#3730a3',
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>⚡ Auto-Mapped Objective:</span>{' '}
                    <span style={{ fontWeight: 600, color: '#4338ca' }}>{currentGoalDef.campaign_objective}</span>
                    <span style={{ color: '#94a3b8' }}>|</span>
                    <span style={{ fontWeight: 700 }}>API Goal:</span>{' '}
                    <span style={{ fontWeight: 600, color: '#4338ca' }}>{currentGoalDef.optimization_goal}</span>
                  </div>

                  {/* Conditional Conversion Event Picker (custom_event_type) */}
                  {currentGoalDef.requires_pixel_or_event ? (
                    <div>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#4338ca', display: 'block', marginBottom: 4 }}>
                        Conversion Event (<code>custom_event_type</code>)
                      </label>
                      <select
                        value={currentCustomEvent}
                        onChange={(e) => handleCustomEventTypeChange(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '7px 10px',
                          borderRadius: 8,
                          border: '1px solid #a5b4fc',
                          backgroundColor: '#ffffff',
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: '#1e1b4b',
                        }}
                      >
                        {CUSTOM_EVENT_TYPE_OPTIONS.map((opt) => {
                          const val = typeof opt === 'string' ? opt : (opt.value || opt);
                          const pretty = val.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
                          const label = typeof opt === 'string' ? `${val} (${pretty})` : (opt.label || opt.value || opt);
                          return (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                      <div style={{ fontSize: 10, color: '#64748b', marginTop: 3 }}>
                        Routed to <code>promoted_object.custom_event_type</code> for {currentGoalDef.promoted_object_type}
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '6px 10px',
                        borderRadius: 6,
                        backgroundColor: '#f1f5f9',
                        border: '1px dashed #cbd5e1',
                        fontSize: 11,
                        color: '#64748b',
                      }}
                    >
                      ℹ️ Pixel / App event not required for <strong>{currentGoalDef.label}</strong> (promoted object: {currentGoalDef.promoted_object_type})
                    </div>
                  )}

                  {/* ATTRIBUTION SETTING (attributionSetting / attribution_setting) */}
                  <div style={{ marginTop: 2 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#4338ca' }}>
                        Attribution Setting (<code>attributionSetting</code>)
                      </label>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          backgroundColor: '#ede9fe',
                          color: '#6d28d9',
                          border: '1px solid #ddd6fe',
                        }}
                      >
                        {resolveAttributionBadge(formData.attributionSetting || formData.attribution_setting)}
                      </span>
                    </div>

                    <select
                      value={resolveAttributionKey(formData.attributionSetting || formData.attribution_setting)}
                      onChange={(e) => handleAttributionSettingChange(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: '1px solid #a5b4fc',
                        backgroundColor: '#ffffff',
                        fontSize: 11.5,
                        fontWeight: 600,
                        color: '#1e1b4b',
                      }}
                    >
                      {META_ATTRIBUTION_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })()}

            {/* Header for Dynamic Funnel Stages */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
              <div>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                  Active Funnel Stages ({funnelsList.length})
                </span>
                <div style={{ fontSize: 10.5, color: '#64748b' }}>
                  Multi-stage funnels running on account {formData.account_name ? `${formData.account_name} (${formData.ad_account_id || formData.adAccountId})` : (formData.ad_account_id || formData.adAccountId || 'Meta Ads')}
                </div>
              </div>
              <button
                onClick={handleAddFunnelStage}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: '1px solid #bfdbfe',
                  backgroundColor: '#eff6ff',
                  color: '#2563eb',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                + Add Another Funnel Stage
              </button>
            </div>

            {/* Render Each Funnel Block in `funnels[]` */}
            {funnelsList.map((funnel, fIdx) => {
              const stageUpper = (
                funnel.auto_detected_stage ||
                funnel.classifiedStage ||
                (fIdx === 0 ? 'BoFU' : fIdx === 1 ? 'MoFU' : 'ToFU')
              ).toUpperCase();

              const isToFU = stageUpper.includes('TOFU');
              const isMoFU = stageUpper.includes('MOFU');

              const stageClasses = isToFU
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : isMoFU
                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200';

              const stageColors = isToFU
                ? { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' }
                : isMoFU
                ? { bg: '#fffbeb', text: '#b45309', border: '#fde68a' }
                : { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' };

              return (
                <div
                  key={funnel.funnel_id || fIdx}
                  style={{
                    padding: '14px',
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, gap: 6 }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          backgroundColor: '#e0e7ff',
                          color: '#4338ca',
                          fontSize: 10.5,
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        Stage #{fIdx + 1}
                      </span>
                      <input
                        type="text"
                        className="flex-1 min-w-0 mr-2"
                        value={funnel.name || `Funnel Stage #${fIdx + 1}`}
                        onChange={(e) => handleUpdateFunnel(fIdx, 'name', e.target.value)}
                        placeholder="Funnel Stage Name"
                        style={{
                          flex: 1,
                          minWidth: 0,
                          marginRight: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          color: '#0f172a',
                          border: '1px solid #cbd5e1',
                          borderRadius: 6,
                          padding: '4px 8px',
                          backgroundColor: '#ffffff',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span
                        className={`px-2.5 py-1 rounded-md text-xs font-bold ${stageClasses}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 6,
                          border: `1px solid ${stageColors.border}`,
                          backgroundColor: stageColors.bg,
                          color: stageColors.text,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {stageUpper}
                      </span>
                      <button
                        onClick={() => handleDeleteFunnelStage(fIdx)}
                        style={{
                          color: '#ef4444',
                          border: 'none',
                          backgroundColor: 'transparent',
                          cursor: 'pointer',
                          fontSize: 13,
                        }}
                        title="Delete Funnel Stage"
                      >
                        🗑
                      </button>
                    </div>
                  </div>

                  {/* Free-form Funnel Prompt Box */}
                  <div>
                    <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 3 }}>
                      Free-form Funnel Prompt Box (`funnel_prompt_box`)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Instructions for this funnel stage (e.g. Broad awareness hook or Clearance 50% discount for retargeting)"
                      value={funnel.funnel_prompt_box || funnel.rawPrompt || ''}
                      onChange={(e) => {
                        handleUpdateFunnel(fIdx, 'funnel_prompt_box', e.target.value);
                        handleUpdateFunnel(fIdx, 'rawPrompt', e.target.value);
                      }}
                      style={{ width: '100%', padding: '7px 9px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11.5 }}
                    />
                  </div>

                  {/* Targeting & Exclusion Row */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div>
                      <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569' }}>
                        Audience Targeting (`audience_type`)
                      </label>
                      <select
                        value={funnel.audience_type || (isToFU ? 'Cold' : isMoFU ? 'Warm' : 'Hot')}
                        onChange={(e) => handleUpdateFunnel(fIdx, 'audience_type', e.target.value)}
                        style={{ width: '100%', padding: '6px', borderRadius: 6, border: '1px solid #cbd5e1', marginTop: 2, fontSize: 11 }}
                      >
                        <option value="Cold">Lookalike 1% + Broad Interest (Cold)</option>
                        <option value="Warm">Engagers & Video Viewers 75% (Warm)</option>
                        <option value="Hot">Website Visitors & Cart 30D (Hot Retargeting)</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569', marginBottom: 4 }}>
                        Exclusions (`exclude_purchasers`)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#334155', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={funnel.exclude_purchasers !== false}
                          onChange={(e) => handleUpdateFunnel(fIdx, 'exclude_purchasers', e.target.checked)}
                        />
                        Exclude 30-day purchasers
                      </label>
                    </div>
                  </div>

                  {/* Full-Width Pixel Event */}
                  <div>
                    <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 3 }}>
                      Pixel Event
                    </label>
                    <select
                      value={funnel.pixel_event || funnel.optimizationEvent || 'Purchase'}
                      onChange={(e) => {
                        handleUpdateFunnel(fIdx, 'pixel_event', e.target.value);
                        handleUpdateFunnel(fIdx, 'optimizationEvent', e.target.value);
                      }}
                      style={{
                        width: '100%',
                        padding: '7px 9px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 11.5,
                        backgroundColor: '#ffffff',
                      }}
                    >
                      <option value="LandingPageViews">LandingPageViews (ToFU)</option>
                      <option value="ThruPlay">ThruPlay (ToFU Video)</option>
                      <option value="AddToCart">AddToCart (MoFU)</option>
                      <option value="Lead">Lead (MoFU)</option>
                      <option value="Purchase">Purchase (BoFU)</option>
                    </select>
                  </div>

                  {/* Funnel Stage Attribution Setting */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
                      <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569' }}>
                        Stage Attribution Setting
                      </label>
                      <span
                        style={{
                          fontSize: 9.5,
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          backgroundColor: '#ede9fe',
                          color: '#6d28d9',
                          border: '1px solid #ddd6fe',
                        }}
                      >
                        {resolveAttributionBadge(funnel.attributionSetting || funnel.attribution_setting || formData.attributionSetting)}
                      </span>
                    </div>
                    <select
                      value={resolveAttributionKey(funnel.attributionSetting || funnel.attribution_setting || formData.attributionSetting)}
                      onChange={(e) => {
                        const newKey = resolveAttributionKey(e.target.value);
                        const spec = resolveAttributionSpec(newKey);
                        handleUpdateFunnel(fIdx, 'attributionSetting', newKey);
                        handleUpdateFunnel(fIdx, 'attribution_setting', newKey);
                        handleUpdateFunnel(fIdx, 'attribution_spec', spec);
                      }}
                      style={{
                        width: '100%',
                        padding: '6px 8px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        fontSize: 11,
                        backgroundColor: '#ffffff',
                      }}
                    >
                      {META_ATTRIBUTION_OPTIONS.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Kill-switch / Guardrail rule */}
                  <div style={{ padding: '6px 8px', borderRadius: 6, backgroundColor: '#f1f5f9', border: '1px solid #e2e8f0', fontSize: 10.5 }}>
                    <span style={{ fontWeight: 600, color: '#475569' }}>🛡️ Guardrail Kill-Switch:</span>{' '}
                    <span style={{ color: '#0f172a' }}>
                      {funnel.guardrail_rule || 'Auto-pause ad set if CPA exceeds 1.5x target or ROAS < 1.5x after ₹1500 spend.'}
                    </span>
                  </div>

                  {/* Read-only UTM Parameter Preview Pill */}
                  <div style={{ padding: '5px 8px', borderRadius: 6, backgroundColor: '#eff6ff', border: '1px solid #dbeafe', fontSize: 10, color: '#1e40af', wordBreak: 'break-all' }}>
                    <span style={{ fontWeight: 700 }}>🔗 UTM:</span>{' '}
                    <code>utm_source=meta&utm_medium=paid_social&utm_campaign={slugify(formData.unitName || 'aura_luxe')}_{stageUpper.toLowerCase()}&utm_content={funnel.funnel_id || `stage_${fIdx + 1}`}</code>
                  </div>

                  {funnel.matched_worksheet_tab && (
                    <div style={{ fontSize: 10.5, color: '#059669', fontWeight: 600 }}>
                      ✓ Matched Sheet Tab: <strong>{funnel.matched_worksheet_tab}</strong>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Drawer Footer */}
      <div
        style={{
          padding: '14px 20px',
          borderTop: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          backgroundColor: '#ffffff',
        }}
      >
        <button
          onClick={handleSave}
          style={{
            flex: 1,
            height: 42,
            borderRadius: 10,
            border: 'none',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            fontSize: 13,
            fontWeight: 700,
            boxShadow: '0 2px 8px rgba(15, 23, 42, 0.15)',
            cursor: 'pointer',
          }}
        >
          Save Node Details
        </button>

        <button
          onClick={() => {
            onDeleteNode?.(node.id);
            onClose?.();
          }}
          title="Delete Node"
          style={{
            width: 42,
            height: 42,
            borderRadius: 10,
            border: '1px solid #fecaca',
            backgroundColor: '#fef2f2',
            color: '#dc2626',
            fontSize: 15,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          🗑
        </button>
      </div>
    </div>
  );
}
