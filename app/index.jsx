import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as SecureStore from "expo-secure-store";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Dimensions,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Animatable from "react-native-animatable";
import { useFocusEffect } from "@react-navigation/native";
import SkeletonHome from "../components/ui/Home/skeletonHome";
import { FontFamily } from "../GlobalStyles";
import { loginAPI } from "../services/Api";
import apiConfig from "../services/apiConfig";
import { showToast } from "../utils/Toaster";
import appsFlyer from "react-native-appsflyer";

const { width, height } = Dimensions.get("window");
const baseURL = apiConfig.API_URL;
const WELCOME_SCREEN_VIEWED_KEY = "welcome_screen_viewed";

// Responsive image height (same pattern as rewardtc.jsx)
const getImageHeight = () => {
  const aspectRatio = height / width;
  if (aspectRatio > 2.15) return height * 0.42;
  if (aspectRatio > 1.8) return height * 0.4;
  if (aspectRatio > 1.6) return height * 0.38;
  return height * 0.36;
};

const CAROUSEL_ITEMS = [
  {
    line1: "Search Your Nearby Fitness Centers",
    line2: "Book Fitness Classes From ₹99",
  },
  {
    line1: "Search Your Nearby Gyms",
    line2: "Book Daily Pass From ₹49",
  },
];

// Lightweight carousel — no FlatList, no heavy lib, just Animated opacity
const TextCarousel = () => {
  const [index, setIndex] = useState(0);
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const interval = setInterval(() => {
      // Fade out
      Animated.timing(opacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }).start(() => {
        setIndex((prev) => (prev + 1) % CAROUSEL_ITEMS.length);
        // Fade in
        Animated.timing(opacity, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }).start();
      });
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const item = CAROUSEL_ITEMS[index];

  return (
    <Animated.View style={[styles.carouselContainer, { opacity }]}>
      <Text style={styles.carouselLine1}>{item.line1}</Text>
      <Text style={styles.carouselLine2}>{item.line2}</Text>
    </Animated.View>
  );
};

const Login = () => {
  const router = useRouter();
  const [role] = useState("client");
  const [mobileNumber, setMobileNumber] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const shakeAnimation = useRef(new Animated.Value(0)).current;
  const [showInputModal, setShowInputModal] = useState(false);

  const modalSlideY = useRef(new Animated.Value(height)).current;
  const inputRef = useRef(null);

  const imageHeight = getImageHeight();

  useEffect(() => {
    checkWelcomeStatus();
  }, []);

  const checkWelcomeStatus = async () => {
    try {
      const value = await AsyncStorage.getItem(WELCOME_SCREEN_VIEWED_KEY);
      if (value === "true") return;

      trackAppOpen();
      const deviceId =
        Math.random().toString(15).substring(2) + Date.now().toString(15);
      await AsyncStorage.setItem("device_id", deviceId);

      appsFlyer
        .logEvent("af_app_open", {
          device_id: deviceId,
          device_type: Platform.OS,
        })
        .catch((err) => console.log("AppsFlyer error:", err));

      await AsyncStorage.setItem(WELCOME_SCREEN_VIEWED_KEY, "true");
    } catch (error) {
      console.log("checkWelcomeStatus error:", error);
    }
  };

  const trackAppOpen = async () => {
    try {
      await axios.post(`${baseURL}/app_open/track`, { platform: Platform.OS });
    } catch (_) {}
  };

  useFocusEffect(
    useCallback(() => {
      checkAuthentication();
    }, []),
  );

  const checkAuthentication = async () => {
    try {
      setInitializing(true);
      const accessToken = await SecureStore.getItemAsync("access_token");
      const clientId = await AsyncStorage.getItem("client_id");
      const storedRole = (await AsyncStorage.getItem("role")) || "client";

      if (!accessToken) {
        setInitializing(false);
        return;
      }

      try {
        const response = await axios.get(`${baseURL}/auth/verify`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (response.status === 200) {
          router.replace("/client/home");
        }
      } catch (_) {
        if (clientId) {
          try {
            const refreshResponse = await axios.post(
              `${baseURL}/auth/refresh`,
              {
                id: clientId,
                role: storedRole,
              },
            );
            if (refreshResponse?.status === 200) {
              await SecureStore.setItemAsync(
                "access_token",
                refreshResponse.data.access_token,
              );
              return checkAuthentication();
            } else {
              await clearTokens();
            }
          } catch (_) {
            await clearTokens();
          }
        } else {
          await clearTokens();
        }
      }

      setInitializing(false);
    } catch (_) {
      await clearTokens();
      setInitializing(false);
    }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  const clearTokens = async () => {
    try {
      await SecureStore.deleteItemAsync("access_token");
      checkAuthentication();
    } catch (_) {}
  };

  const login = async () => {
    if (!mobileNumber || mobileNumber.length < 10) {
      shakeInputs();
      return;
    }

    setIsLoading(true);
    try {
      const response = await loginAPI({
        mobile_number: mobileNumber,
        role,
      });
      if (response?.status === 200) {
        router.replace({
          pathname: "/OtpVerification",
          params: { mobile: mobileNumber },
        });
      } else {
        showToast({
          type: "error",
          title: "Error",
          desc:
            response?.detail || "Something went wrong. Please try again later",
        });
      }
    } catch (error) {
      showToast({
        type: "error",
        title: "Error",
        desc:
          error?.response?.detail ||
          "Something went wrong. Please try again later",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const shakeInputs = () => {
    Animated.sequence([
      Animated.timing(shakeAnimation, {
        toValue: 10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnimation, {
        toValue: -10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnimation, {
        toValue: 10,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(shakeAnimation, {
        toValue: 0,
        duration: 50,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const openInputModal = () => {
    setShowInputModal(true);
    Animated.timing(modalSlideY, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setTimeout(() => inputRef.current?.focus(), 100);
    });
  };

  const closeInputModal = () => {
    Animated.timing(modalSlideY, {
      toValue: height,
      duration: 250,
      useNativeDriver: true,
    }).start(() => setShowInputModal(false));
    Keyboard.dismiss();
  };

  if (initializing) {
    return <SkeletonHome type="home" priority="low" />;
  }

  return (
    <View style={styles.container}>
      {/* Hero Image */}
      <View style={[styles.imageContainer, { height: imageHeight }]}>
        <Image
          source={require("../assets/images/login/login.webp")}
          style={styles.heroImage}
          contentFit="cover"
          contentPosition="top"
          priority="high"
        />
      </View>

      {/* Bottom Card */}
      <View style={styles.card}>
        {/* Text Carousel */}
        <TextCarousel />

        {/* Signup or Login */}
        <Text style={styles.signupTitle}>Signup or Login</Text>

        {/* Phone Input (opens modal) */}
        <Animated.View
          style={{ transform: [{ translateX: shakeAnimation }], width: "100%" }}
        >
          <TouchableOpacity
            style={styles.inputDisplay}
            onPress={openInputModal}
            activeOpacity={0.8}
          >
            <View style={styles.inputContent}>
              <Text style={styles.flagEmoji}>🇮🇳</Text>
              <Text style={styles.countryCode}>+91</Text>
              <View style={styles.verticalDivider} />
              <Text
                style={
                  mobileNumber
                    ? styles.inputTextFilled
                    : styles.inputTextPlaceholder
                }
              >
                {mobileNumber || "Enter mobile Number"}
              </Text>
            </View>
          </TouchableOpacity>
        </Animated.View>

        {/* Continue Button */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            (!mobileNumber || mobileNumber.length < 10) &&
              styles.buttonDisabled,
          ]}
          onPress={login}
          disabled={isLoading || !mobileNumber || mobileNumber.length < 10}
        >
          {isLoading ? (
            <Animatable.View
              animation="pulse"
              easing="ease-out"
              iterationCount="infinite"
            >
              <Ionicons name="fitness" size={24} color="#FFFFFF" />
            </Animatable.View>
          ) : (
            <Text style={styles.continueButtonText}>Continue</Text>
          )}
        </TouchableOpacity>

        {/* Terms */}
        <View style={styles.termsContainer}>
          <Text style={styles.termsText}>
            By continuing you agree to our{" "}
            <Text
              style={styles.linkText}
              onPress={() =>
                Linking.openURL("https://fymble.app/terms-and-conditions/")
              }
            >
              Terms & Conditions
            </Text>
            {" & "}
            <Text
              style={styles.linkText}
              onPress={() =>
                Linking.openURL("https://fymble.app/privacy-policy/")
              }
            >
              Privacy Policy
            </Text>
          </Text>
        </View>
      </View>

      {/* Keyboard Modal */}
      <Modal
        visible={showInputModal}
        transparent
        animationType="none"
        statusBarTranslucent
      >
        <Pressable style={styles.modalOverlay} onPress={closeInputModal}>
          <Pressable style={styles.pressableContainer}>
            <Animated.View
              style={[
                styles.modalContent,
                { transform: [{ translateY: modalSlideY }] },
              ]}
            >
              <View style={styles.modalHandle} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Enter Mobile Number</Text>
                <TouchableOpacity onPress={closeInputModal}>
                  <Ionicons name="close" size={24} color="#333" />
                </TouchableOpacity>
              </View>
              <View style={styles.modalInputWrapper}>
                <Text style={styles.modalFlag}>🇮🇳</Text>
                <Text style={styles.countryCodeText}>+91</Text>
                <View style={styles.modalDivider} />
                <TextInput
                  ref={inputRef}
                  style={styles.modalInput}
                  placeholder="Enter 10 digit number"
                  placeholderTextColor="#767676"
                  keyboardType="phone-pad"
                  value={mobileNumber}
                  onChangeText={(text) =>
                    setMobileNumber(text.replace(/[^0-9]/g, ""))
                  }
                  maxLength={10}
                />
                {mobileNumber.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setMobileNumber("")}
                    style={styles.clearButton}
                  >
                    <Ionicons name="close-circle" size={20} color="#888" />
                  </TouchableOpacity>
                )}
              </View>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  (!mobileNumber || mobileNumber.length < 10) &&
                    styles.modalButtonDisabled,
                ]}
                onPress={() => {
                  closeInputModal();
                  if (mobileNumber.length === 10) login();
                }}
                disabled={!mobileNumber || mobileNumber.length < 10}
              >
                <Text style={styles.modalButtonText}>Done</Text>
              </TouchableOpacity>
            </Animated.View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  // --- Hero Image ---
  imageContainer: {
    width: "100%",
    overflow: "hidden",
    marginTop: 60,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  // --- Bottom Card ---
  card: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: width * 0.06,
    paddingBottom: Platform.OS === "ios" ? 28 : 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  // --- Carousel ---
  carouselContainer: {
    alignItems: "center",
    marginBottom: 12,
    minHeight: 44,
  },
  carouselLine1: {
    fontSize: 14,
    fontFamily: FontFamily.urbanistMedium,
    color: "#444444",
    textAlign: "center",
    lineHeight: 20,
    fontWeight: "700",
  },
  carouselLine2: {
    fontSize: 14,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#222222",
    textAlign: "center",
    lineHeight: 20,
    fontWeight: "700",
  },
  divider: {
    width: "90%",
    height: 1,
    backgroundColor: "#F0F0F0",
    marginBottom: 14,
  },
  // --- Signup or Login ---
  signupTitle: {
    fontSize: 18,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#1A1A1A",
    alignSelf: "flex-start",
    marginBottom: 12,
    marginTop: 6,
  },
  // --- Input ---
  inputDisplay: {
    width: "100%",
    backgroundColor: "#F8F8F8",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8E8E8",
    marginBottom: 14,
  },
  inputContent: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    height: 52,
  },
  flagEmoji: {
    fontSize: 20,
    marginRight: 8,
  },
  countryCode: {
    fontSize: 16,
    fontFamily: FontFamily.urbanistMedium,
    color: "#333333",
    marginRight: 8,
  },
  verticalDivider: {
    width: 1,
    height: 20,
    backgroundColor: "#DDDDDD",
    marginRight: 10,
  },
  inputTextFilled: {
    flex: 1,
    fontSize: 15,
    fontFamily: FontFamily.urbanistMedium,
    color: "#333333",
  },
  inputTextPlaceholder: {
    flex: 1,
    fontSize: 15,
    fontFamily: FontFamily.urbanistMedium,
    color: "#AAAAAA",
  },
  // --- Continue Button ---
  continueButton: {
    width: "100%",
    height: 50,
    backgroundColor: "#FF5757",
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
    marginTop: 30,
    ...Platform.select({
      ios: {
        shadowColor: "#FF5757",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.35,
        shadowRadius: 8,
      },
      android: { elevation: 6 },
    }),
  },
  buttonDisabled: {
    backgroundColor: "#CCCCCC",
    ...Platform.select({
      ios: { shadowColor: "transparent" },
      android: { elevation: 0 },
    }),
  },
  continueButtonText: {
    fontSize: 16,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#FFFFFF",
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  // --- Terms ---
  termsContainer: {
    width: "100%",
  },
  termsText: {
    color: "#888888",
    fontSize: 10,
    textAlign: "center",
    lineHeight: 17,
    flexShrink: 1,
  },
  linkText: {
    color: "#FF5757",
    textDecorationLine: "underline",
  },
  // --- Modal ---
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  pressableContainer: {
    width: "100%",
    height: height * 0.65,
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: width * 0.06,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? height * 0.05 : height * 0.03,
    minHeight: height * 0.75,
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: "#DDDDDD",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 25,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#333333",
  },
  modalInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8F8F8",
    borderRadius: 14,
    paddingHorizontal: 15,
    height: 56,
    marginBottom: 25,
  },
  modalFlag: {
    fontSize: 20,
    marginRight: 8,
  },
  countryCodeText: {
    fontSize: 17,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#333333",
    marginRight: 8,
  },
  modalDivider: {
    width: 1,
    height: 24,
    backgroundColor: "#DDDDDD",
    marginRight: 10,
  },
  modalInput: {
    flex: 1,
    fontSize: 17,
    fontFamily: FontFamily.urbanistMedium,
    color: "#333333",
    paddingVertical: 0,
    paddingRight: 40,
  },
  clearButton: {
    position: "absolute",
    right: 15,
  },
  modalButton: {
    backgroundColor: "#FF5757",
    height: 52,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#FF5757",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: { elevation: 6 },
    }),
  },
  modalButtonDisabled: {
    backgroundColor: "#CCCCCC",
    ...Platform.select({
      ios: { shadowColor: "transparent" },
      android: { elevation: 0 },
    }),
  },
  modalButtonText: {
    fontSize: 17,
    fontFamily: FontFamily.urbanistSemiBold,
    color: "#FFFFFF",
    fontWeight: "600",
  },
});

export default Login;
