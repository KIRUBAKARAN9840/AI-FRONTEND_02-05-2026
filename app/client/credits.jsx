import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  BackHandler,
  Text,
  Modal,
  ActivityIndicator,
  Linking,
  Platform,
} from "react-native";
import { useState, useEffect, useCallback, useRef } from "react";
import { Image } from "expo-image";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Purchases from "react-native-purchases";
import * as Clipboard from "expo-clipboard";
import axiosInstance from "../../services/axiosInstance";
import { handleNutritionPay } from "../../components/ui/Payment/nutritionpayfn";
import { showToast } from "../../utils/Toaster";

const PRODUCT_SKU = "credit_50";

// Module-level flag to ensure Purchases.configure() runs only once per app
// lifetime. Re-configuring mid-session can corrupt RevenueCat's internal
// purchase queue state and cause ITEM_NOT_OWNED errors.
let revenueCatConfigured = false;
const ensureRevenueCatConfigured = (apiKey) => {
  if (revenueCatConfigured) return;
  if (!apiKey) throw new Error("Missing RevenueCat API key");
  Purchases.configure({ apiKey });
  revenueCatConfigured = true;
};

const whatIsCredit = [
  {
    icon: "qr-code-scanner",
    title: "Scan & Log Food",
    desc: "Use KyraAI Food Scanner to instantly scan any food item and log it to your diet.",
  },
  {
    icon: "analytics",
    title: "Macros & Micros Breakdown",
    desc: "Get a detailed breakdown of carbohydrates, proteins, fats, fiber, sodium & more.",
  },

  {
    icon: "lightbulb",
    title: "Food Analysis & Insights",
    desc: "Receive AI-powered insights about your food choices and nutritional patterns.",
  },
];

const CreditsScreen = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Processing states
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState("");
  const [backendVerified, setBackendVerified] = useState(false);
  const [purchased, setPurchased] = useState(false);
  // Order tracking
  const [orderId, setOrderId] = useState(null);

  // Credits balance
  const [balance, setBalance] = useState(null);
  const [balanceLoading, setBalanceLoading] = useState(true);

  useEffect(() => {
    const fetchBalance = async () => {
      try {
        setBalanceLoading(true);
        const { data } = await axiosInstance.get(
          "/api/v2/nutrition_purchase/status",
        );
        setBalance(data?.credits ?? 0);
        setPurchased(data?.nutrition_purchased);
      } catch {
        setBalance(0);
      } finally {
        setBalanceLoading(false);
      }
    };
    fetchBalance();
  }, []);

  // Nutrition payment flow states
  const [nutriPayProcessing, setNutriPayProcessing] = useState(false);
  const [nutriPayStep, setNutriPayStep] = useState("");
  const [nutriPaySuccess, setNutriPaySuccess] = useState(false);
  const [nutriPayFailed, setNutriPayFailed] = useState(false);
  const nutriPayInProgress = useRef(false);

  // Modals
  const [showTimeoutModal, setShowTimeoutModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showFailedModal, setShowFailedModal] = useState(false);
  const [failedOrderId] = useState(null);
  const [creditsGranted, setCreditsGranted] = useState(50);
  const [newBalance, setNewBalance] = useState(null);

  // Auto-navigate to home 1.5s after success
  useEffect(() => {
    if (!showSuccessModal) return;
    const t = setTimeout(() => {
      setShowSuccessModal(false);
      router.push("/client/home");
    }, 1500);
    return () => clearTimeout(t);
  }, [showSuccessModal]);

  // Polling timer
  const timerRef = useRef(null);
  const clearTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };
  useEffect(() => clearTimer, []);

  useEffect(() => {
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        router.back();
        return true;
      },
    );
    return () => backHandler.remove();
  }, []);

  // ─── Helpers ────────────────────────────────────────────────────────────────

  const waitForCommandCompletion = useCallback(
    async (requestId, label = "credits") => {
      const maxAttempts = 20;
      let delayMs = 2000;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const { data } = await axiosInstance.get(
          `/api/v2/credits/googleplay/commands/${requestId}`,
          { headers: { "ngrok-skip-browser-warning": "true" } },
        );

        if (data?.status === "completed") {
          return data?.data || {};
        }

        if (data?.status === "failed") {
          throw new Error(data?.error || `${label} failed. Please try again.`);
        }

        // pending_webhook or processing — keep polling
        const jitterMs = Math.random() * 300;
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(delayMs + jitterMs, 10000)),
        );
        delayMs = Math.min(delayMs * 1.5, 10000);
      }

      throw new Error(
        `${label} is taking longer than expected. Please retry in a moment.`,
      );
    },
    [],
  );

  const retryVerification = async (verifyFunction, maxAttempts = 5) => {
    const delays = [3000, 5000, 7000, 9000, 10000];

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        setProcessingStep("Confirming payment...");
        const result = await verifyFunction();
        if (result && (result.captured || result.verified)) {
          return { success: true, data: result };
        }
        if (attempt < maxAttempts) {
          await new Promise((resolve) =>
            setTimeout(resolve, delays[attempt - 1]),
          );
        }
      } catch {
        if (attempt < maxAttempts) {
          await new Promise((resolve) =>
            setTimeout(resolve, delays[attempt - 1]),
          );
        }
      }
    }
    return { success: false, data: null };
  };

  const startPolling = () => {
    let attemptCount = 0;
    setProcessingStep("Confirming payment...");

    timerRef.current = setInterval(async () => {
      attemptCount++;

      try {
        const clientId = await AsyncStorage.getItem("client_id");
        const idempotencyKey = `cr_verify_poll_${clientId}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 9)}`;

        const { data: verifyCommand } = await axiosInstance.post(
          `/api/v2/credits/verify`,
          { idempotency_key: idempotencyKey },
          {
            headers: {
              "Idempotency-Key": idempotencyKey,
              "ngrok-skip-browser-warning": "true",
            },
          },
        );

        const verification = await waitForCommandCompletion(
          verifyCommand?.request_id,
          "credits verify poll",
        );

        if (verification?.verified || verification?.captured) {
          clearTimer();
          setOrderId((prev) => verification?.order_id ?? prev);
          if (verification?.credits_granted)
            setCreditsGranted(verification.credits_granted);
          if (verification?.new_balance != null)
            setNewBalance(verification.new_balance);
          setBackendVerified(true);
          setTimeout(() => {
            setIsProcessing(false);
            setShowSuccessModal(true);
          }, 1000);
        } else if (attemptCount >= 10) {
          clearTimer();
          setIsProcessing(false);
          setShowTimeoutModal(true);
        }
      } catch {
        if (attemptCount >= 10) {
          clearTimer();
          setIsProcessing(false);
          setShowTimeoutModal(true);
        }
      }
    }, 2500);
  };

  // ─── Google Play (RevenueCat) purchase ─────────────────────────────────────

  const handleGooglePlayPurchase = async () => {
    setIsProcessing(true);
    setProcessingStep("Initializing...");

    try {
      const clientId = await AsyncStorage.getItem("client_id");
      if (!clientId) throw new Error("Client ID not found");

      // STEP 1 — Create order
      setProcessingStep("Creating order...");
      const idempotencyKey = `cr_order_${clientId}_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 10)}`;

      const { data: orderCommand } = await axiosInstance.post(
        `/api/v2/credits/googleplay/purchase`,
        {
          product_sku: PRODUCT_SKU,
          currency: "INR",
          idempotency_key: idempotencyKey,
        },
        {
          headers: {
            "Idempotency-Key": idempotencyKey,
            "ngrok-skip-browser-warning": "true",
          },
        },
      );

      // STEP 2 — Poll until order is ready
      setProcessingStep("Setting up order...");
      const order = await waitForCommandCompletion(
        orderCommand?.request_id,
        "credits order",
      );
      setOrderId(order?.order_id || null);

      // STEP 3 — Configure RevenueCat (once per app lifetime) & trigger Google Play purchase
      setProcessingStep("Setting up payment...");
      ensureRevenueCatConfigured(order?.api_key);
      await Purchases.logIn(clientId);
      await Purchases.setAttributes({
        order_id: order.order_id,
        client_id: clientId,
      });

      setProcessingStep("Processing payment...");
      const offerings = await Purchases.getOfferings();
      const allPackages = Object.values(offerings?.all ?? {}).flatMap(
        (o) => o.availablePackages ?? [],
      );
      const pkg = allPackages.find(
        (p) =>
          p.product?.identifier === PRODUCT_SKU || p.identifier === PRODUCT_SKU,
      );
      if (!pkg) {
        throw new Error("Product not found. Please try again later.");
      }
      const { customerInfo } = await Purchases.purchasePackage(pkg);

      const hasActiveEntitlements =
        Object.keys(customerInfo.entitlements.active).length > 0;
      const hasNonSubscriptions =
        customerInfo.nonSubscriptionTransactions?.length > 0;

      // For one-time products there are no active subscriptions — check non-sub transactions
      if (!hasActiveEntitlements && !hasNonSubscriptions) {
        throw new Error(
          "Purchase completed but could not verify entitlement. Please contact support.",
        );
      }

      // STEP 4 — Verify purchase
      const verifyFunc = async () => {
        const verifyKey = `cr_verify_${clientId}_${Date.now()}_${Math.random()
          .toString(36)
          .slice(2, 9)}`;
        const { data: verifyCommand } = await axiosInstance.post(
          `/api/v2/credits/googleplay/verify`,
          { idempotency_key: verifyKey, order_id: order?.order_id },
          {
            headers: {
              "Idempotency-Key": verifyKey,
              "ngrok-skip-browser-warning": "true",
            },
          },
        );
        // STEP 5 — Poll until credits are granted
        const verification = await waitForCommandCompletion(
          verifyCommand?.request_id,
          "credits verify",
        );
        setOrderId((prev) => verification?.order_id ?? prev);
        if (verification?.credits_granted)
          setCreditsGranted(verification.credits_granted);
        if (verification?.new_balance != null)
          setNewBalance(verification.new_balance);
        return verification;
      };

      const verificationResult = await retryVerification(verifyFunc, 5);

      if (verificationResult.success) {
        setBackendVerified(true);
        setProcessingStep("Done");
        setTimeout(() => {
          setIsProcessing(false);
          setShowSuccessModal(true);
        }, 1000);
      } else {
        // Fallback: start polling
        setProcessingStep("Confirming payment...");
        startPolling();
      }
    } catch (error) {
      clearTimer();
      setIsProcessing(false);
      if (!error.userCancelled) {
        showToast({
          type: "error",
          title: "Purchase Failed",
          desc:
            error.message ||
            "There was an error processing your purchase. Please try again.",
        });
      }
    }
  };

  const handlePurchasePress = () => {
    handleGooglePlayPurchase();
  };

  const handleNutritionPurchase = async () => {
    if (nutriPayInProgress.current) return;
    nutriPayInProgress.current = true;
    setNutriPayProcessing(true);
    setNutriPayStep("Initializing...");

    const response = await handleNutritionPay({
      onStep: setNutriPayStep,
    });

    nutriPayInProgress.current = false;

    if (response?.success) {
      setNutriPayProcessing(false);
      setNutriPaySuccess(true);
    } else if (response?.pendingPolling) {
      setNutriPayProcessing(false);
      setNutriPaySuccess(true);
    } else if (response?.userCancelled) {
      setNutriPayProcessing(false);
    } else {
      setNutriPayProcessing(false);
      setNutriPayFailed(true);
    }
  };

  const handleCopyOrderId = async () => {
    try {
      await Clipboard.setStringAsync(orderId || "");
      showToast({ type: "success", title: "Copied", desc: "Order ID copied" });
    } catch {
      // ignore
    }
  };

  const handleEmailPress = () => {
    const email = "support@fymble.app";
    const subject = orderId
      ? `Credits Purchase Issue - Order ID: ${orderId}`
      : "Credits Purchase Issue";
    const body = orderId
      ? `Hi,\n\nI'm facing an issue with my credits purchase.\n\nOrder ID: ${orderId}\n\nPlease help.\n\nThank you.`
      : "Hi,\n\nI'm facing an issue with my credits purchase.\n\nPlease help.\n\nThank you.";
    Linking.openURL(
      `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    ).catch(() => {});
  };

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <TouchableOpacity
          style={styles.headerBackButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#000000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>KyraAI Credits</Text>
        <View style={styles.headerPlaceholder} />
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110 }}
      >
        {/* Content */}
        <View style={styles.contentContainer}>
          {/* Available Credits Card */}
          <View style={styles.creditsCard}>
            <View style={styles.creditsCardLeft}>
              <Text style={styles.creditsLabel}>Available Credits</Text>
              <Text style={styles.creditsSubtext}>
                1 credit = 1 KyraAI food scan
              </Text>
            </View>
            <View style={styles.creditsCardRight}>
              <Image
                source={require("../../assets/images/credit.png")}
                style={styles.coinSmall}
                contentFit="contain"
              />
              {balanceLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.creditsCount}>
                  {newBalance ?? balance ?? 0}
                </Text>
              )}
            </View>
          </View>

          {/* What is a Credit */}
          <View style={styles.section}>
            <View style={styles.cardShadow}>
              <Text style={styles.sectionTitle}>
                What are{" "}
                <Text style={styles.highlightText}>KyraAI Credits?</Text>
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardDescription}>
                Credits power the{" "}
                <Text style={styles.highlightText}>KyraAI Food Scanner</Text> —
                your smart nutrition companion. Each credit gives you one
                detailed food scan.
              </Text>

              {whatIsCredit.map((item, index) => (
                <View key={index} style={styles.featureItem}>
                  <View style={styles.featureIconWrap}>
                    <MaterialIcons name={item.icon} size={20} color="#FF5757" />
                  </View>
                  <View style={styles.featureTextWrap}>
                    <Text style={styles.featureTitle}>{item.title}</Text>
                    <Text style={styles.featureDesc}>{item.desc}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* How to get more credits — hidden on iOS */}
          {Platform.OS !== "ios" && (
            <View style={styles.section}>
              <View style={styles.cardShadow}>
                <Text style={styles.sectionTitle}>
                  How to Get More{" "}
                  <Text style={styles.highlightText}>Credits</Text>
                </Text>
              </View>

              {/* Purchase credits card */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Buy Credits</Text>
                <Text style={styles.cardDescription}>
                  Purchase additional credits anytime to keep scanning and
                  logging your food.
                </Text>
                <View style={styles.rewardItem}>
                  <Text style={styles.bulletPoint}>•</Text>
                  <Text style={styles.rewardText}>
                    <Text style={styles.rewardAmount}>50 Credits</Text>{" "}
                    available as a one-time top-up for{" "}
                    <Text style={styles.rewardAmount}>just ₹99</Text>
                  </Text>
                </View>
              </View>

              {!purchased && (
                <TouchableOpacity
                  style={styles.scanNutriCard}
                  activeOpacity={0.9}
                  onPress={
                    Platform.OS === "android"
                      ? handleNutritionPurchase
                      : undefined
                  }
                >
                  {/* Header */}
                  <View style={styles.scanNutriCardHeader}>
                    <Text style={styles.scanNutriCardHeaderText}>
                      🔥 Fix Your Diet Starting Today
                    </Text>
                    <Text style={styles.scanNutriCardHeaderSub}>
                      Get a personalized plan based on what you eat
                    </Text>
                  </View>

                  {/* Content card */}
                  <View style={styles.scanNutriCardBody}>
                    <Text style={styles.scanNutriCardBodyTitle}>
                      1:1 Nutrition Guidance
                    </Text>
                    {/* Save badge */}
                    {Platform.OS !== "ios" && (
                      <View style={styles.scanNutriSaveBadge}>
                        <Ionicons name="flame" size={13} color="#fff" />
                        <Text style={styles.scanNutriSaveBadgeText}>
                          Save ₹3000 Today
                        </Text>
                      </View>
                    )}
                    <View style={styles.scanNutriBodyRow}>
                      <View style={styles.scanNutriCardBodyLeft}>
                        {[
                          "Personalized Diet Plan for Your Goals",
                          "Expert Guidance(1:1 Support)",
                          "AI Food Analysis & Smart Suggestions",
                          "Daily Progress & Habit Tracking",
                        ].map((item) => (
                          <View key={item} style={styles.scanNutriBulletRow}>
                            <Ionicons
                              name="checkmark"
                              size={13}
                              color="#28A745"
                              style={{ marginRight: 4, marginTop: 2 }}
                            />
                            <Text style={styles.scanNutriBulletText}>
                              {item}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>

                  {/* Footer */}
                  {Platform.OS !== "ios" && (
                    <View style={styles.scanNutriCardFooter}>
                      <View style={styles.scanNutriPriceRow}>
                        <Text style={styles.scanNutriPrice}>₹1999</Text>
                        <Text style={styles.scanNutriPriceOld}> ₹4999</Text>
                      </View>
                      <TouchableOpacity
                        onPress={handleNutritionPurchase}
                        activeOpacity={0.85}
                        style={styles.scanNutriBtn}
                      >
                        <LinearGradient
                          colors={["#28A745", "#007BFF"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.scanNutriBtnGradient}
                        >
                          <Text style={styles.scanNutriBtnText}>
                            Get My Diet Plan
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>
                      <Text style={styles.scanNutriTrustedText}>
                        Trusted by 5k+ Users
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom CTA — hidden on iOS */}
      {Platform.OS !== "ios" && (
        <View style={[styles.bottomContainer, { bottom: insets.bottom + 12 }]}>
          <TouchableOpacity
            style={styles.purchaseButton}
            onPress={handlePurchasePress}
          >
            <LinearGradient
              colors={["#D89319", "#E6B136"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.purchaseGradient}
            >
              <Image
                source={require("../../assets/images/refer/coin.webp")}
                style={{ width: 22, height: 22 }}
                contentFit="contain"
              />
              <Text style={styles.purchaseText}>
                Purchase 50 Credits at ₹99
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      {/* Processing Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={isProcessing}
        onRequestClose={() => {}}
      >
        <View style={styles.processingModalOverlay}>
          <View style={styles.processingModalContent}>
            <ActivityIndicator size="large" color="#FF5757" />
            <Text style={styles.processingTitle}>Processing Payment</Text>
            {processingStep ? (
              <Text style={styles.processingText}>{processingStep}</Text>
            ) : null}
            {backendVerified && (
              <Text style={styles.successVerifiedText}>
                ✅ Payment Verified!
              </Text>
            )}
          </View>
        </View>
      </Modal>

      {/* Payment Failed Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showFailedModal}
        onRequestClose={() => setShowFailedModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.timeoutModalContent}>
            <MaterialIcons name="error" size={56} color="#FF5757" />
            <Text style={[styles.timeoutTitle, { marginTop: 12 }]}>
              Payment Failed
            </Text>
            <Text style={styles.timeoutDescription}>
              Payment not received. Please try again or contact support if the
              issue persists.
            </Text>
            {failedOrderId && (
              <View style={styles.orderIdContainer}>
                <Text style={styles.orderIdLabel}>Order ID:</Text>
                <TouchableOpacity
                  style={styles.orderIdCopyRow}
                  onPress={async () => {
                    await Clipboard.setStringAsync(failedOrderId);
                    showToast({
                      type: "success",
                      title: "Copied",
                      desc: "Order ID copied",
                    });
                  }}
                >
                  <Text style={styles.orderIdValue}>{failedOrderId}</Text>
                  <Ionicons
                    name="copy-outline"
                    size={20}
                    color="#007BFF"
                    style={styles.copyIcon}
                  />
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.modalRetryBtn}
                onPress={() => setShowFailedModal(false)}
              >
                <Text style={styles.modalRetryText}>Try Again</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowFailedModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Timeout / Pending Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showTimeoutModal}
        onRequestClose={() => setShowTimeoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.timeoutModalContent}>
            <View style={styles.timeoutIconContainer}>
              <Text style={styles.timeoutIcon}>⏱️</Text>
            </View>
            <Text style={styles.timeoutTitle}>Payment Processing Pending</Text>
            <Text style={styles.timeoutDescription}>
              Your payment is being processed. Credits may take a few moments to
              appear in your account.
            </Text>
            {orderId && (
              <View style={styles.orderIdContainer}>
                <Text style={styles.orderIdLabel}>Your Order ID:</Text>
                <TouchableOpacity
                  style={styles.orderIdCopyRow}
                  onPress={handleCopyOrderId}
                >
                  <Text style={styles.orderIdValue}>{orderId}</Text>
                  <Ionicons
                    name="copy-outline"
                    size={20}
                    color="#007BFF"
                    style={styles.copyIcon}
                  />
                </TouchableOpacity>
              </View>
            )}
            <View style={styles.timeoutInfoBox}>
              <Text style={styles.timeoutInfoText}>
                If credits don't appear shortly, contact us at{" "}
                <Text
                  style={styles.supportEmailLink}
                  onPress={handleEmailPress}
                >
                  support@fymble.app
                </Text>
              </Text>
            </View>
            <TouchableOpacity
              style={styles.timeoutCloseButton}
              onPress={() => {
                setShowTimeoutModal(false);
                router.push("/client/help");
              }}
            >
              <Text style={styles.timeoutCloseButtonText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Success Modal — auto-routes to home after 1.5s */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showSuccessModal}
        onRequestClose={() => {
          setShowSuccessModal(false);
          router.push("/client/home");
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successModalContent}>
            <View style={styles.successIconContainer}>
              <Text style={styles.successIcon}>🎉</Text>
            </View>
            <Text style={styles.successTitle}>Congratulations!</Text>
            <Text style={styles.successMessage}>
              You got {creditsGranted} credits!
              {newBalance != null
                ? `\nYour new balance: ${newBalance} credits`
                : ""}
            </Text>
          </View>
        </View>
      </Modal>

      {/* ── Nutrition Payment Processing Modal ── */}
      <Modal
        animationType="fade"
        transparent
        visible={nutriPayProcessing}
        onRequestClose={() => {}}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <View style={styles.processingModalContent}>
            <ActivityIndicator size="large" color="#28A745" />
            <Text style={[styles.processingTitle, { color: "#333" }]}>
              Processing Payment
            </Text>
            {nutriPayStep ? (
              <Text style={styles.processingText}>{nutriPayStep}</Text>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* ── Nutrition Purchase Success Modal ── */}
      <Modal
        animationType="fade"
        transparent
        visible={nutriPaySuccess}
        onRequestClose={() => setNutriPaySuccess(false)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <View style={styles.processingModalContent}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                backgroundColor: "#F0FFF4",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Ionicons name="checkmark-circle" size={48} color="#28A745" />
            </View>
            <Text style={[styles.processingTitle, { color: "#28A745" }]}>
              Purchase Successful!
            </Text>
            <Text
              style={{
                fontSize: 14,
                color: "#666",
                textAlign: "center",
                marginTop: 8,
              }}
            >
              Your nutrition package with 4 sessions is active. Book your first
              session now to get started!
            </Text>
            <TouchableOpacity
              style={[styles.scanNutriBtn, { marginTop: 16, width: "100%" }]}
              activeOpacity={0.85}
              onPress={() => {
                setNutriPaySuccess(false);
                router.push("/client/nutritionBooking");
              }}
            >
              <LinearGradient
                colors={["#28A745", "#007BFF"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.scanNutriBtnGradient}
              >
                <Text style={styles.scanNutriBtnText}>Book Your Slot Now</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ marginTop: 12, paddingVertical: 8 }}
              activeOpacity={0.7}
              onPress={() => setNutriPaySuccess(false)}
            >
              <Text style={{ color: "#888", fontSize: 14, fontWeight: "500" }}>
                I'll book later
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Nutrition Purchase Failed Modal ── */}
      <Modal
        animationType="fade"
        transparent
        visible={nutriPayFailed}
        onRequestClose={() => setNutriPayFailed(false)}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          <View style={styles.processingModalContent}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: 36,
                backgroundColor: "#FFF0F0",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Ionicons name="close-circle" size={48} color="#FF5757" />
            </View>
            <Text style={[styles.processingTitle, { color: "#FF5757" }]}>
              Payment Failed
            </Text>
            <Text
              style={{
                fontSize: 14,
                color: "#666",
                textAlign: "center",
                marginTop: 8,
              }}
            >
              Payment could not be processed. Please try again.
            </Text>
            <TouchableOpacity
              style={[styles.scanNutriBtn, { marginTop: 16, width: "100%" }]}
              activeOpacity={0.85}
              onPress={() => setNutriPayFailed(false)}
            >
              <LinearGradient
                colors={["#28A745", "#007BFF"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.scanNutriBtnGradient}
              >
                <Text style={styles.scanNutriBtnText}>Try Again</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export default CreditsScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F9FA",
  },
  scrollView: {
    flex: 1,
  },
  header: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 15,
    paddingBottom: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  headerBackButton: {
    padding: 5,
    width: 40,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#000000",
    flex: 1,
    textAlign: "center",
  },
  headerPlaceholder: {
    width: 40,
  },
  contentContainer: {
    paddingBottom: 20,
  },
  // Available credits card
  creditsCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: "#F0E6CC",
  },
  creditsCardLeft: {
    flex: 1,
    justifyContent: "center",
  },
  creditsCardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  creditsLabel: {
    fontSize: 13,
    color: "#888",
    fontWeight: "500",
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  coinSmall: {
    width: 30,
    height: 30,
  },
  creditsCount: {
    fontSize: 36,
    fontWeight: "700",
    color: "#000000",
  },
  creditsSubtext: {
    fontSize: 12,
    color: "#999",
  },
  // Sections
  section: {
    marginTop: 20,
  },
  cardShadow: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    marginBottom: 8,
    marginHorizontal: -16,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "400",
    color: "#1A1A1A",
    paddingHorizontal: 30,
    paddingVertical: 10,
  },
  highlightText: {
    color: "#FF5757",
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 0,
    marginHorizontal: 16,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    marginTop: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4B4B4B",
    marginBottom: 6,
  },
  cardDescription: {
    fontSize: 13,
    color: "#666",
    marginBottom: 14,
    lineHeight: 20,
  },
  // Feature rows
  featureItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 14,
  },
  featureIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#FFF0F0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  featureTextWrap: {
    flex: 1,
  },
  featureTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#333",
    marginBottom: 2,
  },
  featureDesc: {
    fontSize: 12,
    color: "#888",
    lineHeight: 18,
  },
  // Reward items
  rewardItem: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  bulletPoint: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FF5757",
    marginRight: 8,
    marginTop: 1,
  },
  rewardAmount: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FF5757",
  },
  rewardText: {
    fontSize: 12,
    color: "#666",
    flex: 1,
    lineHeight: 20,
  },
  // Nutrition plan card
  planCard: {
    borderWidth: 1.5,
    borderColor: "#FFD6B0",
    backgroundColor: "#FFFAF6",
    paddingTop: 20,
  },
  planBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderBottomLeftRadius: 8,
  },
  planBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  planPrice: {
    fontSize: 28,
    fontWeight: "700",
    color: "#FF5757",
    marginBottom: 14,
  },
  planPriceUnit: {
    fontSize: 14,
    fontWeight: "400",
    color: "#999",
  },
  planBenefitItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
    gap: 10,
  },
  planBenefitText: {
    fontSize: 12,
    color: "#555",
    flex: 1,
    lineHeight: 18,
  },
  planBenefitBold: {
    fontWeight: "700",
    color: "#333",
  },
  // Try Now button
  tryNowButton: {
    marginTop: 14,
    borderRadius: 8,
    overflow: "hidden",
    alignSelf: "stretch",
  },
  tryNowGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 8,
  },
  tryNowText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  // Bottom CTA
  bottomContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 7,
    backgroundColor: "#F8F9FA",
  },
  purchaseButton: {
    borderRadius: 8,
    overflow: "hidden",
  },
  purchaseGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 10,
    borderRadius: 8,
  },
  purchaseText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  // Processing modal
  processingModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  processingModalContent: {
    width: "80%",
    backgroundColor: "white",
    borderRadius: 15,
    padding: 30,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  processingTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#333",
    marginTop: 15,
    marginBottom: 8,
  },
  processingText: {
    fontSize: 13,
    color: "#888",
    textAlign: "center",
  },
  successVerifiedText: {
    fontSize: 16,
    color: "#4CAF50",
    fontWeight: "600",
    marginTop: 12,
  },
  // Shared modal overlay
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  // Timeout modal
  timeoutModalContent: {
    width: "85%",
    backgroundColor: "white",
    borderRadius: 15,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  timeoutIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#FFF3E0",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  timeoutIcon: {
    fontSize: 30,
  },
  timeoutTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333",
    marginBottom: 8,
    textAlign: "center",
  },
  timeoutDescription: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  orderIdContainer: {
    backgroundColor: "#F5F5F5",
    borderRadius: 8,
    padding: 12,
    width: "100%",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  orderIdLabel: {
    fontSize: 12,
    color: "#888",
    marginBottom: 4,
    textAlign: "center",
  },
  orderIdCopyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  orderIdValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    fontFamily: "monospace",
  },
  copyIcon: {
    marginLeft: 4,
  },
  timeoutInfoBox: {
    backgroundColor: "#FFF9E6",
    borderRadius: 8,
    padding: 14,
    width: "100%",
    marginBottom: 20,
  },
  timeoutInfoText: {
    fontSize: 13,
    color: "#555",
    lineHeight: 20,
    textAlign: "center",
  },
  supportEmailLink: {
    fontSize: 13,
    fontWeight: "600",
    color: "#007BFF",
    textDecorationLine: "underline",
  },
  timeoutCloseButton: {
    backgroundColor: "#FF5757",
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 10,
    width: "100%",
    alignItems: "center",
  },
  timeoutCloseButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
  },
  // Failed modal buttons
  modalBtns: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  modalRetryBtn: {
    flex: 1,
    backgroundColor: "#FF5757",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  modalRetryText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  modalCancelBtn: {
    flex: 1,
    backgroundColor: "#F0F0F0",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  modalCancelText: {
    color: "#555",
    fontWeight: "600",
    fontSize: 14,
  },
  // Success modal
  successModalContent: {
    width: "85%",
    backgroundColor: "white",
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  successIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FFF8E1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  successIcon: {
    fontSize: 45,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: "700",
    color: "#333",
    marginBottom: 12,
    textAlign: "center",
  },
  successMessage: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
  },
  // ── Scan Results Diet Plan Promo Card ──
  scanNutriCard: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    marginBottom: 16,
    borderWidth: Platform.OS === "ios" ? 1 : 0,
    borderColor: "#ddd",
    marginHorizontal: 16,
    marginTop: 20,
  },
  scanNutriCardHeader: {
    backgroundColor: "#F4FAFF",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    alignItems: "center",
  },
  scanNutriCardHeaderText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1A1A",
    textAlign: "center",
  },
  scanNutriCardHeaderSub: {
    fontSize: 12,
    color: "#555",
    textAlign: "center",
    marginTop: 3,
  },
  scanNutriCardBody: {
    backgroundColor: "#F4FAFF",
    marginHorizontal: 12,
    marginTop: 10,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#D9ECFF",
    overflow: "visible",
  },
  scanNutriCardBodyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 6,
  },
  scanNutriSaveBadge: {
    position: "absolute",
    top: -1,
    right: -1,
    backgroundColor: "#FF6900",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderBottomLeftRadius: 12,
    borderTopRightRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 5,
    zIndex: 10,
  },
  scanNutriSaveBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  scanNutriBodyRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  scanNutriCardBodyLeft: {
    flex: 1,
  },
  scanNutriBulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 4,
  },
  scanNutriBulletText: {
    fontSize: 12,
    color: "#555",
    lineHeight: 18,
    flex: 1,
  },
  scanNutriCardFooter: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    alignItems: "center",
  },
  scanNutriPriceRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  scanNutriPrice: {
    fontSize: 26,
    fontWeight: "800",
    color: "#1A1A1A",
  },
  scanNutriPriceOld: {
    fontSize: 14,
    color: "#999",
    textDecorationLine: "line-through",
    marginLeft: 6,
    alignSelf: "flex-end",
    marginBottom: 2,
  },
  scanNutriBtn: {
    borderRadius: 30,
    overflow: "hidden",
    width: "80%",
    marginBottom: 10,
  },
  scanNutriBtnGradient: {
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 30,
  },
  scanNutriBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  scanNutriTrustedText: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#555",
  },
});
