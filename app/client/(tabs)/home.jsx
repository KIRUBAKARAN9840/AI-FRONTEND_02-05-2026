import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  forwardRef,
} from "react";
import {
  StyleSheet,
  Dimensions,
  Animated,
  Platform,
  View,
  Text,
  ImageBackground,
  BackHandler,
  ToastAndroid,
  TouchableOpacity,
  Modal,
  Linking,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { registerForPushNotificationsAsync } from "../../../components/usePushNotifications";

import { Ionicons } from "@expo/vector-icons";
import {
  getCachedLocation,
  peekPermissionStatus,
  refreshPermissionStatus,
  clearLocationCache,
} from "../../../services/locationCache";
import * as Location from "expo-location";
import LottieView from "lottie-react-native";
import {
  getHomeDataAPI,
  requestGymsAPI,
  joinNutritionSession,
  checkScanEligibilityAPI,
} from "../../../services/clientApi";
import { handleNutritionPay } from "../../../components/ui/Payment/nutritionpayfn";
import { showToast } from "../../../utils/Toaster";
import { MaskedText } from "../../../components/ui/MaskedText";
import { useTabScroll } from "../../../context/TabScrollContext";
import Footer from "../../../components/ui/Home/progesspage/footer";

const { width } = Dimensions.get("window");

const SESSION_IMAGES = {
  Aerobic: require("../../../assets/images/home_content/aerobics.webp"),
  Boxing: require("../../../assets/images/home_content/boxing.webp"),
  Dance: require("../../../assets/images/home_content/dance.webp"),
  Gymnastics: require("../../../assets/images/home_content/gymnastics.webp"),
  "Martial Arts": require("../../../assets/images/home_content/martial_arts.webp"),
  "Personal Trainer": require("../../../assets/images/home_content/personal_trainer.webp"),
  Pilates: require("../../../assets/images/home_content/pilates.webp"),
  Swimming: require("../../../assets/images/home_content/swimming.webp"),
  Yoga: require("../../../assets/images/home_content/yoga.webp"),
  Zumba: require("../../../assets/images/home_content/zumba.webp"),
};
const DEFAULT_SESSION_IMAGE = require("../../../assets/images/home_content/aerobics.webp");

// Static skeleton box — no animation, zero ongoing overhead
const SkeletonBox = ({ style }) => <View style={[styles.skeletonBox, style]} />;

// ─── Trending Classes Timer ───────────────────────────────────────────────
// Self-contained: only this tiny component re-renders every second.
// Counts down from now to today's `earliestSlot` time (e.g. "20:00").
// If the slot has already passed or is invalid, component renders nothing.
const getSecsUntilSlot = (slot) => {
  if (!slot || typeof slot !== "string") return 0;
  const [hh, mm] = slot.split(":").map((v) => parseInt(v, 10));
  if (Number.isNaN(hh) || Number.isNaN(mm)) return 0;
  const now = new Date();
  const target = new Date(now);
  target.setHours(hh, mm, 0, 0);
  return Math.max(0, Math.floor((target - now) / 1000));
};

const TrendingClassesTimer = ({ earliestSlot, nextDay }) => {
  const [secs, setSecs] = useState(() => getSecsUntilSlot(earliestSlot));

  // Re-seed when slot changes (e.g. after API refresh)
  useEffect(() => {
    setSecs(getSecsUntilSlot(earliestSlot));
  }, [earliestSlot]);

  useEffect(() => {
    if (secs <= 0) return;
    const id = setInterval(() => {
      setSecs((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [earliestSlot]);

  if (secs <= 0) return null;

  const h = String(Math.floor(secs / 3600)).padStart(2, "0");
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");

  return (
    <LinearGradient
      colors={["#1A1A2E", "#16213E"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.trendingTimerBanner}
    >
      <Text style={styles.trendingTimerFire}>🔥</Text>
      <Text style={styles.trendingTimerLabel} numberOfLines={1}>
        {nextDay
          ? "Trending classes tomorrow in"
          : "Trending classes starts within"}
      </Text>
      <Text style={styles.trendingTimerDigits}>
        {h}:{m}:{s}
      </Text>
    </LinearGradient>
  );
};

const ShimmerBadge = ({ children, shimmerTranslate }) => (
  <View style={styles.priceBadgeShadow}>
    <View style={styles.priceBadge}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shimmerOverlay,
          { transform: [{ translateX: shimmerTranslate }] },
        ]}
      >
        <LinearGradient
          colors={[
            "rgba(255,255,255,0)",
            "rgba(255,255,255,0.6)",
            "rgba(255,255,255,0)",
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  </View>
);

// --- Lottie banner components (separate so only the active one loads in memory) ---

const SlideBanner = forwardRef(({ onPress }, ref) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    style={{ overflow: "hidden" }}
  >
    <LinearGradient
      colors={["#C7DAFF", "#C7DAFF", "#ffffff"]}
      locations={[0, 0.75, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.fitnessClassBannerFirst}
    >
      <View style={styles.fitnessClassBannerLeft}>
        <Text style={styles.fitnessClassBannerTitle}>Fitness Classes</Text>
        <Text style={styles.fitnessClassBannerSub}>
          Book top-rated fitness{"\n"}classes near you today
        </Text>
        <View style={styles.fitnessClassBannerPricePill}>
          <Text style={styles.fitnessClassBannerPriceText}>
            Starting At Just ₹99
          </Text>
        </View>
      </View>
      <View style={styles.fitnessClassBannerImageWrap}>
        <LottieView
          ref={ref}
          source={require("../../../assets/gif/slide.json")}
          autoPlay={false}
          loop
          renderToHardwareTextureAndroid
          style={{ position: "absolute", top: -20, width: "100%", height: 220 }}
        />
      </View>
    </LinearGradient>
  </TouchableOpacity>
));

const OfferBanner = forwardRef(({ onPress }, ref) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    style={{ overflow: "hidden" }}
  >
    <LinearGradient
      colors={["#C7DAFF", "#C7DAFF", "#ffffff"]}
      locations={[0, 0.75, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.fitnessClassBanner}
    >
      <LottieView
        ref={ref}
        source={require("../../../assets/gif/offer.json")}
        autoPlay={false}
        loop
        renderToHardwareTextureAndroid
        style={{ position: "absolute", top: -50, width: "100%", height: 200 }}
      />
      <Text style={styles.fitnessClassBannerText}>
        Book Fitness Classes Near You
      </Text>
    </LinearGradient>
  </TouchableOpacity>
));

const ScannerBanner = forwardRef(({ onPress }, ref) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    style={{ overflow: "hidden" }}
  >
    <LinearGradient
      colors={["#C7DAFF", "#C7DAFF", "#FFFFFF"]}
      locations={[0, 0.75, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.fitnessClassBannerScanner}
    >
      <LottieView
        ref={ref}
        source={require("../../../assets/gif/scanner.json")}
        autoPlay={false}
        loop
        renderToHardwareTextureAndroid
        style={{ position: "absolute", width: "100%", height: 130 }}
      />
    </LinearGradient>
  </TouchableOpacity>
));

const DailyPassBanner = forwardRef(({ onPress }, ref) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    style={{ overflow: "hidden" }}
  >
    {/* <LinearGradient
      colors={["#FFF5F5", "#FFF5F5", "#FFF5F5"]}
      locations={[0, 0.75, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.fitnessClassBannerScanner}
    > */}
    <ImageBackground
      source={require("../../../assets/images/home_content/bg.webp")}
      style={styles.fitnessClassBannerScanner}
    >
      <LottieView
        ref={ref}
        source={require("../../../assets/gif/dailypass.json")}
        autoPlay={false}
        loop
        renderToHardwareTextureAndroid
        style={{ position: "absolute", width: "100%", height: 130 }}
      />
    </ImageBackground>
    {/* </LinearGradient> */}
  </TouchableOpacity>
));
const HOME_GIF_MAP = {
  falling_gif: "first",
  "99_offer": "second",
  ai_diet: "third",
  dailypass: "fourth",
};

const getGifBgColor = (gif) => {
  switch (gif) {
    case "first":
    case "second":
    case "third":
      return "#C7DAFF";
    case "fourth":
      return "#FFF5F5";
    default:
      return "#C7DAFF";
  }
};

const FETCH_COOLDOWN = 30000;

// Returns next batch start hours based on IST day of week.
// Saturday in IST -> 48 hours (skip Sunday), other days -> 24 hours.
const getNextBatchHours = () => {
  const nowIstMs = Date.now() + 5.5 * 60 * 60 * 1000;
  const istDay = new Date(nowIstMs).getUTCDay(); // 0=Sun ... 6=Sat
  return istDay === 6 ? 48 : 24;
};

const HomeScreen = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollY = useTabScroll();
  const lastFetchTime = useRef(0);
  const locationFetched = useRef(false);
  const doubleBackPressRef = useRef(false);
  const backTimeoutRef = useRef(null);
  const lottieRef = useRef(null);
  const viewAllLottieRef = useRef(null);
  const creditIconScale = useRef(new Animated.Value(1)).current;

  const sharedPulse = useRef(new Animated.Value(1)).current;
  const sharedShimmer = useRef(new Animated.Value(0)).current;
  const shimmerTranslate = useMemo(
    () =>
      sharedShimmer.interpolate({
        inputRange: [0, 1],
        outputRange: [-60, 129],
      }),
    [sharedShimmer],
  );
  const badgeWiggle = useRef(new Animated.Value(0)).current;
  const badgeRotate = useMemo(
    () =>
      badgeWiggle.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: ["-6deg", "0deg", "6deg"],
      }),
    [badgeWiggle],
  );

  // Animations only run while screen is focused — zero overhead on other tabs
  useFocusEffect(
    useCallback(() => {
      const wiggleAnim = Animated.loop(
        Animated.sequence([
          Animated.delay(2500),
          Animated.timing(badgeWiggle, {
            toValue: 1,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(badgeWiggle, {
            toValue: -1,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(badgeWiggle, {
            toValue: 1,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(badgeWiggle, {
            toValue: -1,
            duration: 60,
            useNativeDriver: true,
          }),
          Animated.timing(badgeWiggle, {
            toValue: 0,
            duration: 60,
            useNativeDriver: true,
          }),
        ]),
      );
      const pulseAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(sharedPulse, {
            toValue: 1.06,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(sharedPulse, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.delay(1400),
        ]),
      );
      const shimmerAnim = Animated.loop(
        Animated.sequence([
          Animated.timing(sharedShimmer, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.delay(1200),
          Animated.timing(sharedShimmer, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      );
      wiggleAnim.start();
      pulseAnim.start();
      shimmerAnim.start();
      return () => {
        wiggleAnim.stop();
        pulseAnim.stop();
        shimmerAnim.stop();
      };
    }, [badgeWiggle, sharedPulse, sharedShimmer]),
  );

  const [locationArea, setLocationArea] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [locationDenied, setLocationDenied] = useState(false);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [credits, setCredits] = useState(0);
  const [nextDay, setNextDay] = useState(false);
  const [nearbySessions, setNearbySessions] = useState([]);
  const [earliestSlot, setEarliestSlot] = useState(null);
  const [nearbyMemberships, setNearbyMemberships] = useState([]);
  const [homeLoading, setHomeLoading] = useState(true);
  const [gif, setGif] = useState("second");
  const [showDailyPassModal, setShowDailyPassModal] = useState(false);
  const [showReferModal, setShowReferModal] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [showRewardModal, setShowRewardModal] = useState(false);
  const [passesLeft, setPassesLeft] = useState(0);
  const [noGyms, setNoGyms] = useState(false);
  const [locationCoords, setLocationCoords] = useState(null);
  const [gymRequestMsg, setGymRequestMsg] = useState(null);
  const [gymRequested, setGymRequested] = useState(false);
  const [nutritionPurchased, setNutritionPurchased] = useState(false);
  const [notAttended, setNotAttended] = useState(false);
  const [bookingId, setBookingId] = useState(null);
  const [dietPlanAssigned, setDietPlanAssigned] = useState(false);
  const [joinSessionModal, setJoinSessionModal] = useState({
    visible: false,
    type: null, // 'no_link' | 'not_started' | 'expired' | 'not_found'
    message: null,
    bookingDate: null,
    startTime: null,
    endTime: null,
  });
  const [joiningSession, setJoiningSession] = useState(false);
  const [nutritionSchedule, setNutritionSchedule] = useState(null);
  const [showWelcomeCredits, setShowWelcomeCredits] = useState(false);
  const [scanEligibilityChecking, setScanEligibilityChecking] = useState(false);
  const [noCreditsVisible, setNoCreditsVisible] = useState(false);
  const [bookings, setBookings] = useState(null);
  const [nutritionSlots, setNutritionSlots] = useState(null);
  const [nutritionPackage, setNutritionPackage] = useState(null);
  // Payment flow states
  const [nutriPayProcessing, setNutriPayProcessing] = useState(false);
  const [nutriPayStep, setNutriPayStep] = useState("");
  const [nutriPaySuccess, setNutriPaySuccess] = useState(false);
  const [nutriPayFailed, setNutriPayFailed] = useState(false);
  const nutriPayInProgress = useRef(false);

  // ── Memoized navigation handlers (avoid inline arrow re-creation) ──
  const goCredits = useCallback(() => router.push("/client/credits"), []);
  const goAccount = useCallback(() => router.push("/client/account"), []);
  const goAllClass = useCallback(
    () => router.push("/client/(fitnessclass)/allclass"),
    [],
  );
  const goListGyms = useCallback(
    () => router.push("/client/(dailypass)/listgyms"),
    [],
  );
  const goNutritionBooking = useCallback(
    () => router.push("/client/nutritionBooking"),
    [],
  );
  const goNutritionPlan = useCallback(
    () => router.push("/client/(diet)/nutritionplan"),
    [],
  );
  const goListAll = useCallback(
    () => router.push("/client/(membership)/listall"),
    [],
  );
  const goRewardProgram = useCallback(
    () => router.push("/client/rewardprogram"),
    [],
  );

  const fetchAll = async () => {
    try {
      const coords = await getCachedLocation();
      if (coords) {
        setLocationCoords(coords);
        setLocationDenied(false);
      }
      if (!coords) {
        const perm = peekPermissionStatus();
        if (perm && perm.status !== "granted") {
          setLocationDenied(true);
        }
        setHomeLoading(false);
        return;
      }

      // Fire API + reverse geocode in parallel — single coords fetch
      const [data, geoResults] = await Promise.all([
        getHomeDataAPI(coords.lat, coords.lng),
        locationFetched.current
          ? Promise.resolve(null)
          : Location.reverseGeocodeAsync({
              latitude: coords.lat,
              longitude: coords.lng,
            }),
      ]);

      if (data?.status === 200) {
        // console.log(JSON.stringify(data));
        setNextDay(data?.next_day ?? false);
        setCredits(data.credits ?? 0);
        setNearbySessions(data.nearby_sessions ?? []);
        setEarliestSlot(data.earliest_slot ?? null);
        setNearbyMemberships(data.nearby_memberships ?? []);
        setNutritionPurchased(data.nutrition_purchased ?? false);
        setNotAttended(data.not_attended ?? false);

        setBookingId(data.nutrition_booking_id ?? null);
        setDietPlanAssigned(data.diet_plan_assigned ?? false);
        setNutritionSchedule(data.nutrition_schedule ?? null);
        setNutritionPackage(data.nutrition_package ?? null);
        setShowWelcomeCredits(data.first_time_user ?? false);
        setBookings(data.bookings ?? null);
        setNutritionSlots(data.nutrition_slots_available ?? null);
        setReferralCode(data.referral_code ?? "");
        if (data?.no_gyms) {
          setNoGyms(true);
          setGif("third");
        } else {
          const mapped = HOME_GIF_MAP[data?.home_gif];
          if (mapped) setGif(mapped);
        }
        setPassesLeft(data.no_of_passes_left ?? 0);
        if (!data?.no_gyms && data?.dailypass_eligibility) {
          setTimeout(() => setShowDailyPassModal(true), 2000);
        } else if (data?.rewards_eligibility) {
          setTimeout(() => setShowRewardModal(true), 2000);
        } else if (data?.refer_eligibility) {
          setTimeout(() => setShowReferModal(true), 2000);
        }
      } else {
        showToast({
          type: "error",
          title: "Error",
          desc: "Something went wrong. Please try again later",
        });
      }

      if (geoResults && geoResults.length > 0) {
        locationFetched.current = true;
        const r = geoResults[0];
        const area = r.district || r.subregion || r.city || r.name || "";
        const parts = [r.street, r.district, r.city, r.region]
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i);
        setLocationArea(area);
        setLocationAddress(parts.join(", "));
      }
    } catch {
      showToast({
        type: "error",
        title: "Error",
        desc: "Something went wrong. Please try again later",
      });
    } finally {
      setHomeLoading(false);
    }
  };

  const handleEnableLocation = async () => {
    if (requestingLocation) return;
    setRequestingLocation(true);
    try {
      // Check current status without prompting first
      const current = await refreshPermissionStatus();

      // If permission is blocked (denied and cannot ask again), send to settings
      if (current && current.status !== "granted" && !current.canAskAgain) {
        await Linking.openSettings();
        return;
      }

      // Otherwise, prompt by forcing a fresh fetch
      clearLocationCache();
      setHomeLoading(true);
      await fetchAll();
    } finally {
      setRequestingLocation(false);
    }
  };

  const handleDismissWelcomeCredits = async () => {
    setShowWelcomeCredits(false);
  };

  const handleShareReferral = async () => {
    try {
      const message = `Try this amazing Fitness App - Fymble powered by KyraAI.\n\nUse my referral code *${referralCode}* to get ₹100 Fymble cash now on successful registration.\n\n Use the Fymble Cash and Book Daily Pass, Fitness Class, Gym Membership & More.\n\n📱 Download Fymble: https://fymble.app/download\n\n`;
      const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      } else {
        showToast({
          type: "error",
          title: "WhatsApp not found",
          desc: "Please install WhatsApp to use this feature",
        });
      }
    } catch (error) {
      showToast({
        type: "error",
        title: "Error",
        desc: "Failed to open WhatsApp",
      });
    }
  };

  const getBookingLabel = (b) => {
    if (!b) return null;
    const { dailypass, sessions, gym_membership } = b;
    const parts = [];
    if (dailypass) parts.push("Daily Pass");
    if (sessions) parts.push("Fitness Class");
    if (gym_membership) parts.push("Membership");
    return parts.join(" & ") + " Bookings";
  };

  const handleViewBookings = () => {
    if (!bookings) return;
    const { dailypass, sessions, gym_membership } = bookings;
    if (gym_membership && (dailypass || sessions)) {
      router.push("/client/account");
      return;
    }
    if (gym_membership) {
      router.push("/unpaid/activateaccount");
      return;
    }
    if (dailypass) {
      router.push({
        pathname: "/client/allpass",
        params: { tab: "Daily Pass" },
      });
      return;
    }
    if (sessions) {
      router.push({
        pathname: "/client/allpass",
        params: { tab: "Fitness Classes" },
      });
    }
  };

  const handleScanFood = async () => {
    setScanEligibilityChecking(true);
    try {
      const coords = await getCachedLocation();
      const res = await checkScanEligibilityAPI({
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
      });
      if (res?.eligibility === false) {
        setNoCreditsVisible(true);
        return;
      }
      router.push({
        pathname: "/client/(diet)/foodscanner",
        params: {
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          nearby_sessions: JSON.stringify(res?.nearby_sessions ?? []),
          nutrition_purchased: res?.nutrition_purchased || false,
        },
      });
    } finally {
      setScanEligibilityChecking(false);
    }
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
      // Payment went through but verification pending — treat as success
      setNutriPayProcessing(false);
      setNutriPaySuccess(true);
    } else if (response?.userCancelled) {
      setNutriPayProcessing(false);
    } else {
      setNutriPayProcessing(false);
      setNutriPayFailed(true);
    }
  };

  const handleJoinSession = async () => {
    if (!bookingId || joiningSession) return;
    setJoiningSession(true);
    try {
      const res = await joinNutritionSession(bookingId);

      if (res?.status === 200) {
        const d = res.data;
        if (d.join_time && d.meeting_link && d.link) {
          Linking.openURL(d.link).catch(() =>
            showToast({ type: "error", title: "Could not open meeting link" }),
          );
        } else if (d.join_time && !d.meeting_link) {
          setJoinSessionModal({
            visible: true,
            type: "no_link",
            message: d.message,
            bookingDate: d.booking_date,
            startTime: d.start_time,
            endTime: d.end_time,
          });
        } else if (d.session_expired) {
          setJoinSessionModal({
            visible: true,
            type: "expired",
            message: d.message,
            bookingDate: d.booking_date,
            startTime: d.start_time,
            endTime: d.end_time,
          });
        } else {
          setJoinSessionModal({
            visible: true,
            type: "not_started",
            message: d.message,
            bookingDate: d.booking_date,
            startTime: d.start_time,
            endTime: d.end_time,
          });
        }
      } else {
        setJoinSessionModal({
          visible: true,
          type: "not_found",
          message: "Booking not found or not accessible.",
          bookingDate: null,
          startTime: null,
          endTime: null,
        });
      }
    } catch {
      showToast({ type: "error", title: "Failed to join session" });
    } finally {
      setJoiningSession(false);
    }
  };

  // Hook 1: data fetching (no cleanup needed)
  useFocusEffect(
    useCallback(() => {
      fetchAll();
      const now = Date.now();
      if (now - lastFetchTime.current > FETCH_COOLDOWN) {
        lastFetchTime.current = now;
        AsyncStorage.getItem("client_id")
          .then((client_id) => {
            if (client_id) registerForPushNotificationsAsync(client_id);
          })
          .catch(() => {
            showToast({
              type: "error",
              title: "Error",
              desc: "Something went wrong. Please try again later",
            });
          });
      }
    }, []),
  );

  // Play Lotties once the banner actually mounts (homeLoading → false)
  useEffect(() => {
    if (!homeLoading) {
      // Small delay so the LottieView refs are attached after render
      const t = setTimeout(() => {
        lottieRef.current?.play();
        viewAllLottieRef.current?.play();
      }, 100);
      return () => clearTimeout(t);
    }
  }, [homeLoading]);

  // Bounce credit icon once, 2s after data loads
  useEffect(() => {
    if (!homeLoading) {
      const t = setTimeout(() => {
        Animated.sequence([
          Animated.timing(creditIconScale, {
            toValue: 2,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(creditIconScale, {
            toValue: 0.9,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(creditIconScale, {
            toValue: 1.15,
            duration: 120,
            useNativeDriver: true,
          }),
          Animated.timing(creditIconScale, {
            toValue: 1,
            duration: 100,
            useNativeDriver: true,
          }),
        ]).start();
      }, 2000);
      return () => clearTimeout(t);
    }
  }, [homeLoading]);

  // Hook 2: side-effects that need cleanup on blur (Lottie + BackHandler)
  useFocusEffect(
    useCallback(() => {
      lottieRef.current?.play();
      viewAllLottieRef.current?.play();

      const backAction = () => {
        if (doubleBackPressRef.current) {
          BackHandler.exitApp();
          return true;
        }
        doubleBackPressRef.current = true;
        if (Platform.OS === "android") {
          ToastAndroid.show("Press back again to exit", ToastAndroid.SHORT);
        }
        if (backTimeoutRef.current) clearTimeout(backTimeoutRef.current);
        backTimeoutRef.current = setTimeout(() => {
          doubleBackPressRef.current = false;
        }, 2000);
        return true;
      };
      const sub = BackHandler.addEventListener("hardwareBackPress", backAction);

      return () => {
        lottieRef.current?.pause();
        viewAllLottieRef.current?.pause();
        sub.remove();
        if (backTimeoutRef.current) clearTimeout(backTimeoutRef.current);
      };
    }, []),
  );

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      {/* Persistent Location Header */}
      <View
        style={[
          styles.locationHeader,
          {
            paddingTop: insets.top + 8,
            backgroundColor: getGifBgColor(gif),
          },
        ]}
      >
        <TouchableOpacity
          style={styles.locationLeft}
          activeOpacity={0.7}
          onPress={locationDenied ? handleEnableLocation : undefined}
          disabled={!locationDenied}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.locationAreaRow}>
              <Ionicons
                name={locationDenied ? "navigate-outline" : "navigate"}
                size={16}
                color={locationDenied ? "#8A94A6" : "#FF5757"}
                style={styles.locationIcon}
              />
              <Text
                style={[
                  styles.locationArea,
                  locationDenied && styles.locationAreaDenied,
                  { flex: 1 },
                ]}
                numberOfLines={1}
              >
                {locationDenied
                  ? "Location access off"
                  : locationArea || "Fetching location..."}
              </Text>
            </View>
            {locationDenied ? (
              <View style={styles.locationEnableRow}>
                <Text style={styles.locationEnableText} numberOfLines={1}>
                  {requestingLocation
                    ? "Requesting permission..."
                    : "Tap to enable location"}
                </Text>
                {!requestingLocation && (
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color="#FF5757"
                    style={{ marginLeft: 2 }}
                  />
                )}
              </View>
            ) : locationAddress ? (
              <Text style={styles.locationAddressText} numberOfLines={1}>
                {locationAddress}
              </Text>
            ) : null}
          </View>
        </TouchableOpacity>

        <View style={styles.locationRight}>
          <TouchableOpacity
            style={[styles.earnBtn, { backgroundColor: "#FFFFFF" }]}
            activeOpacity={0.8}
            onPress={goCredits}
          >
            <Animated.View style={{ transform: [{ scale: creditIconScale }] }}>
              <Image
                source={require("../../../assets/images/credit.png")}
                style={styles.earnIcon}
                contentFit="contain"
              />
            </Animated.View>
            <View>
              <Text style={styles.earnLabel}>AI Credits</Text>
              {homeLoading ? (
                <SkeletonBox style={{ width: 28, height: 14, marginTop: 1 }} />
              ) : (
                <Text style={styles.earnAmount}>{credits}</Text>
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.avatarBtn, { backgroundColor: getGifBgColor(gif) }]}
            activeOpacity={0.8}
            onPress={goAccount}
          >
            <Ionicons name="person" size={24} color="#7F9ACF" />
          </TouchableOpacity>
        </View>
      </View>

      <Animated.ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + 10 }}
        onScroll={
          scrollY
            ? Animated.event(
                [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                { useNativeDriver: true },
              )
            : undefined
        }
        scrollEventThrottle={16}
      >
        {/* Fitness Classes Banner — same bg as location header */}
        {homeLoading ? (
          <View style={{ alignItems: "center", paddingBottom: 14 }}>
            <SkeletonBox
              style={{
                width: width,
                height: 135,
                borderRadius: 0,
              }}
            />
          </View>
        ) : (
          <>
            {gif === "first" && (
              <SlideBanner ref={lottieRef} onPress={goAllClass} />
            )}
            {gif === "second" && (
              <OfferBanner ref={lottieRef} onPress={goAllClass} />
            )}
            {gif === "third" && <ScannerBanner ref={lottieRef} />}
            {gif === "fourth" && (
              <DailyPassBanner ref={lottieRef} onPress={goListGyms} />
            )}
          </>
        )}

        {/* ── Active Bookings Banner ── */}
        {bookings && (
          <TouchableOpacity
            style={styles.welcomeCreditCardBooking}
            activeOpacity={0.8}
            onPress={handleViewBookings}
          >
            <LinearGradient
              colors={["#6E3A951A", "#4468C91A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.welcomeCreditGradient}
            >
              <View style={styles.welcomeCreditTopRow}>
                <Text
                  style={[styles.welcomeCreditTagBooking, { color: "#000000" }]}
                >
                  My Bookings
                </Text>
              </View>

              <Text
                style={[
                  styles.welcomeCreditTitle,
                  { fontSize: 16, color: "#000000" },
                ]}
              >
                You have{" "}
                <Text
                  style={[styles.welcomeCreditHighlight, { color: "#000000" }]}
                >
                  {getBookingLabel(bookings)}
                </Text>
              </Text>

              <TouchableOpacity
                style={[
                  styles.welcomeCreditPill,
                  { borderRadius: 8, paddingVertical: 6 },
                ]}
                activeOpacity={0.8}
                onPress={handleViewBookings}
              >
                <Ionicons name="calendar-outline" size={14} color="#6A1FA8" />
                <Text
                  style={[styles.welcomeCreditPillText, { color: "#6A1FA8" }]}
                >
                  View Bookings
                </Text>
              </TouchableOpacity>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* ── Nutrition Cards (purchased — shown after My Bookings) ── */}
        {nutritionPurchased && (
          <View
            style={[styles.section, { marginTop: 5, paddingHorizontal: 6 }]}
          >
            {/* ── JOIN CARD: session booked, waiting to attend ── */}
            {notAttended && bookingId && nutritionSchedule ? (
              (() => {
                const formatSessionDateTime = () => {
                  if (
                    !nutritionSchedule?.booking_date ||
                    !nutritionSchedule?.start_time
                  )
                    return "";
                  const dateObj = new Date(nutritionSchedule.booking_date);
                  const day = dateObj.getUTCDate();
                  const month = dateObj.toLocaleString("en-US", {
                    month: "short",
                    timeZone: "UTC",
                  });
                  const rawTime = nutritionSchedule.start_time;
                  const [hStr, mStr] = rawTime.split(":");
                  let h = parseInt(hStr, 10);
                  const mins = mStr || "00";
                  const ampm = h >= 12 ? "PM" : "AM";
                  h = h % 12 || 12;
                  return `${day} ${month} • ${h}:${mins} ${ampm}`;
                };
                return (
                  <View style={styles.nutriStatusCard}>
                    <View style={styles.nutriStatusHeader}>
                      <Image
                        source={require("../../../assets/images/header/nutrition.png")}
                        style={styles.nutriStatusIcon}
                        contentFit="contain"
                      />
                      <Text style={styles.nutriStatusTitle}>
                        Nutrition Session Scheduled
                      </Text>
                    </View>
                    <View style={styles.nutriStatusDateRow}>
                      <Ionicons
                        name="time-outline"
                        size={16}
                        color="#555"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.nutriStatusDate}>
                        {formatSessionDateTime()}
                      </Text>
                    </View>
                    <Text style={styles.nutriStatusSub}>
                      Your session with nutrition expert is booked
                    </Text>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.nutriJoinBtn}
                      onPress={handleJoinSession}
                      disabled={joiningSession}
                    >
                      <Text style={styles.nutriJoinBtnText}>
                        {joiningSession ? "Joining..." : "Join Session"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })()
            ) : nutritionPackage?.has_active_package &&
              nutritionPackage?.next_session_unlocked ? (
              /* ── BOOK CARD: package active, next session unlocked ── */
              <View style={styles.nutriStatusCard}>
                <View style={styles.nutriStatusHeader}>
                  <Image
                    source={require("../../../assets/images/header/nutrition.png")}
                    style={styles.nutriStatusIcon}
                    contentFit="contain"
                  />
                  <Text style={styles.nutriStatusTitle}>
                    Book Your 1:1 Nutrition Session
                  </Text>
                </View>
                <Text style={styles.nutriPlanInProgressTitle}>
                  Nutrition Session {nutritionPackage.next_session_number} (
                  {nutritionPackage.next_session_duration} min)
                </Text>
                <Text style={styles.nutriStatusSub}>
                  {nutritionPackage.sessions_remaining} session
                  {nutritionPackage.sessions_remaining !== 1 ? "s" : ""}{" "}
                  remaining
                </Text>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.nutriJoinBtn}
                  onPress={goNutritionBooking}
                >
                  <Text style={styles.nutriJoinBtnText}>
                    Book Session {nutritionPackage.next_session_number}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : nutritionPackage?.has_active_package &&
              !nutritionPackage?.next_session_unlocked ? (
              /* ── LOCKED CARD: next session not yet unlocked ── */
              <View style={[styles.nutriStatusCard, { opacity: 0.7 }]}>
                <View style={styles.nutriStatusHeader}>
                  <Image
                    source={require("../../../assets/images/header/nutrition.png")}
                    style={styles.nutriStatusIcon}
                    contentFit="contain"
                  />
                  <Text style={styles.nutriStatusTitle}>
                    Nutrition Session Locked
                  </Text>
                </View>
                <Text style={styles.nutriPlanInProgressTitle}>
                  Nutrition Session {nutritionPackage.next_session_number} (
                  {nutritionPackage.next_session_duration} min)
                </Text>
                <View style={styles.nutriStatusDateRow}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={16}
                    color="#999"
                    style={{ marginRight: 6 }}
                  />
                  <Text style={styles.nutriStatusDate}>
                    Unlocks {nutritionPackage.next_unlock_date}
                  </Text>
                </View>
                <Text style={styles.nutriStatusSub}>
                  {nutritionPackage.sessions_remaining} session
                  {nutritionPackage.sessions_remaining !== 1 ? "s" : ""}{" "}
                  remaining
                </Text>
              </View>
            ) : null}

            {/* ── DIET PLAN CARD ── */}
            {dietPlanAssigned && (
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.dietPlanRowCard}
                onPress={goNutritionPlan}
              >
                <Image
                  source={require("../../../assets/images/icons/diet-active.png")}
                  style={styles.dietPlanRowIcon}
                  contentFit="contain"
                />
                <Text style={styles.dietPlanRowText} numberOfLines={1}>
                  Your Nutrition Plan is Ready
                </Text>
                <Text style={styles.dietPlanRowArrow}>›</Text>
              </TouchableOpacity>
            )}

            {/* ── PLAN IN PROGRESS (purchased + attended but plan not assigned yet) ── */}
            {!notAttended &&
              !dietPlanAssigned &&
              !nutritionPackage?.has_active_package &&
              nutritionPackage === null && (
                <View style={[styles.nutriStatusCard, { marginVertical: 12 }]}>
                  <View style={styles.nutriStatusHeader}>
                    <Image
                      source={require("../../../assets/images/header/nutrition.png")}
                      style={styles.nutriStatusIcon}
                      contentFit="contain"
                    />
                    <Text style={styles.nutriStatusTitle}>
                      Plan in Progress
                    </Text>
                  </View>
                  <Text style={styles.nutriPlanInProgressTitle}>
                    Your Personalized Nutrition Plan{"\n"}is Being Prepared
                  </Text>
                  <Text style={styles.nutriStatusSub}>
                    We're analyzing your goals and preferences
                  </Text>
                  <View style={styles.nutriProgressBarBg}>
                    <View style={styles.nutriProgressBarFill} />
                  </View>
                </View>
              )}
          </View>
        )}

        {/* ── First-Time User: Welcome Credits Banner ── */}
        {showWelcomeCredits && (
          <View style={styles.welcomeCreditCard}>
            <LinearGradient
              colors={["#1364D7", "#6A1FA8", "#8F32A1"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.welcomeCreditGradient}
            >
              {/* Close button */}
              <TouchableOpacity
                style={styles.welcomeCreditClose}
                onPress={handleDismissWelcomeCredits}
                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
              >
                <Ionicons
                  name="close"
                  size={16}
                  color="rgba(255,255,255,0.8)"
                />
              </TouchableOpacity>

              {/* Sparkle row */}
              <View style={styles.welcomeCreditTopRow}>
                <Text style={styles.welcomeCreditSparkle}>✨</Text>
                <Text style={styles.welcomeCreditTag}>Welcome Gift</Text>
                <Text style={styles.welcomeCreditSparkle}>✨</Text>
              </View>

              {/* Headline */}
              <Text style={styles.welcomeCreditTitle}>
                You've got{" "}
                <Text style={styles.welcomeCreditHighlight}>5 AI Credits</Text>{" "}
                — FREE !
              </Text>

              {/* Sub text */}
              <Text style={styles.welcomeCreditSub}>
                Use your credits to instantly scan & log food with our AI food
                scanner. No manual entry needed.
              </Text>

              {/* CTA pill */}
              <TouchableOpacity
                style={styles.welcomeCreditPill}
                activeOpacity={0.8}
                onPress={handleScanFood}
                disabled={scanEligibilityChecking}
              >
                <Ionicons name="scan-outline" size={14} color="#1364D7" />
                <Text style={styles.welcomeCreditPillText}>
                  {scanEligibilityChecking ? "Checking…" : "Scan Food Now"}
                </Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        )}

        {!noGyms && (
          <View style={styles.flashSection}>
            <View style={styles.flashHeadingRow}>
              <Ionicons
                name="flash"
                size={16}
                color="#FF5757"
                style={{ marginRight: 3 }}
              />
              <Text style={styles.flashLabel}>Flash</Text>
              <Text style={styles.flashHeadingText}> Deals on Daily Pass</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={goListGyms}
              style={styles.flashCardShadow}
            >
              <ImageBackground
                source={require("../../../assets/images/home_content/dailypass.webp")}
                style={styles.flashCard}
                imageStyle={styles.flashCardImage}
                resizeMode="cover"
              >
                {/* Left content area ~25% */}
                <View style={styles.flashCardContent}>
                  <Text style={styles.flashCardTitle}>Daily pass</Text>
                  <Text style={styles.flashCardSub}>
                    No Membership&nbsp; No Commitment
                  </Text>
                  <Text style={styles.flashFromPrice}>
                    From <Text style={styles.flashFromPriceHighlight}>₹49</Text>
                  </Text>
                  <View style={styles.shimmerBadgeWrapper}>
                    <ShimmerBadge shimmerTranslate={shimmerTranslate}>
                      <View style={styles.shimmerBadgeInner}>
                        <Text style={styles.priceBadgeTextSm}>
                          Get Daily Pass
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={13}
                          color="#fff"
                        />
                      </View>
                    </ShimmerBadge>
                  </View>
                </View>
              </ImageBackground>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Section 1: Trending Workouts Near You ── */}
        {!noGyms &&
          (homeLoading ? (
            <View style={[styles.section, { paddingBottom: 16 }]}>
              <SkeletonBox
                style={{
                  width: "100%",
                  height: 44,
                  borderRadius: 12,
                  marginBottom: 14,
                }}
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <SkeletonBox
                  style={{
                    width: (width - 20 - 10) / 2,
                    height: Math.round(((width - 32 - 10) / 2) * 0.7),
                    borderRadius: 14,
                  }}
                />
                <SkeletonBox
                  style={{
                    width: (width - 20 - 10) / 2,
                    height: Math.round(((width - 32 - 10) / 2) * 0.7),
                    borderRadius: 14,
                  }}
                />
              </View>
            </View>
          ) : (
            nearbySessions.length > 0 && (
              <View style={styles.section}>
                {earliestSlot && getSecsUntilSlot(earliestSlot) > 0 ? (
                  <TrendingClassesTimer
                    earliestSlot={earliestSlot}
                    nextDay={nextDay}
                  />
                ) : (
                  <View style={styles.sectionHeadingRow}>
                    <View style={styles.sectionHeadingLine} />
                    <Text style={styles.sectionHeading}>
                      {nextDay
                        ? "Trending Fitness Classes Tomorrow"
                        : "Trending Fitness Classes Near You"}
                    </Text>
                    <View style={styles.sectionHeadingLine} />
                  </View>
                )}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.trendingScrollContent}
                >
                  {nearbySessions.map((item) => (
                    /* Shadow wrapper — no overflow:hidden so shadow renders on iOS & Android */
                    <TouchableOpacity
                      key={item.key}
                      activeOpacity={0.88}
                      style={styles.trendingCardShadow}
                      onPress={() => {
                        const istOffsetMs = 5.5 * 60 * 60 * 1000;
                        const target = new Date(
                          Date.now() +
                            istOffsetMs +
                            (nextDay ? 24 * 60 * 60 * 1000 : 0),
                        );
                        const yyyy = target.getUTCFullYear();
                        const mm = String(target.getUTCMonth() + 1).padStart(
                          2,
                          "0",
                        );
                        const dd = String(target.getUTCDate()).padStart(2, "0");
                        const slotDateIST = `${yyyy}-${mm}-${dd}`;

                        const params = {
                          gymId: String(item.gym_id),
                          gymName: item.gym_name,
                          sessionId: String(item.session_id),
                          sessionName: item.session_name || "",
                          scheduleId: String(item.schedule_id),
                          slotTime: `${item.start_time} - ${item.end_time}`,
                          trainerId: item?.trainer_id
                            ? String(item.trainer_id)
                            : null,
                          selectedDates: JSON.stringify([slotDateIST]),
                        };
                        router.push({
                          pathname: item.trainer_id
                            ? "/client/(pt)/ptCheckout"
                            : "/client/(fitnessclass)/sessionCheckout",
                          params,
                        });
                      }}
                    >
                      {/* Inner card clips the image + gradient */}
                      <View style={styles.trendingCard}>
                        <ImageBackground
                          source={
                            SESSION_IMAGES[item.session_name] ||
                            DEFAULT_SESSION_IMAGE
                          }
                          style={styles.trendingCardBg}
                          imageStyle={{ borderRadius: 14 }}
                          resizeMode="cover"
                        >
                          <View style={styles.trendingCardTop}>
                            <Text style={styles.trendingCardTitle}>
                              {item.session_name}
                            </Text>
                            <Text style={styles.trendingCardSlots}>
                              {item?.distance_km} km away
                            </Text>
                          </View>
                          <View style={styles.trendingCardBottom}>
                            <View>
                              <Text style={styles.trendingStartAt}>
                                {nextDay ? "Tomorrow at" : "Start at"}
                              </Text>
                              <View style={styles.trendingTimeRow}>
                                <Ionicons
                                  name="time-outline"
                                  size={13}
                                  color="#FF5757"
                                  style={styles.trendingTimeIcon}
                                />
                                <Text style={styles.trendingTime}>
                                  {item.start_time}
                                </Text>
                              </View>
                            </View>
                            <View style={styles.trendingPricePill}>
                              <Text style={styles.trendingPriceText}>
                                ₹{item.price} only
                              </Text>
                            </View>
                          </View>
                        </ImageBackground>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )
          ))}

        <View style={styles.categoryPillRow}>
          {[
            {
              label: "Personal Trainer",
              route: "/client/(pt)/listtrainers",
              params: null,
            },
            {
              label: "Yoga Class",
              route: "/client/(fitnessclass)/listclass",
              params: { session_id: 3, session_name: "Yoga" },
            },
          ].map(({ label, route, params }) => (
            <TouchableOpacity
              key={label}
              style={styles.categoryPill}
              activeOpacity={0.75}
              onPress={() =>
                router.push({ pathname: route, params: params ?? {} })
              }
            >
              <Text style={styles.categoryPillText}>{label}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.categoryPillViewAll}
            activeOpacity={0.75}
            onPress={goAllClass}
          >
            <LottieView
              ref={viewAllLottieRef}
              source={require("../../../assets/gif/view_all.json")}
              autoPlay={false}
              loop
              renderToHardwareTextureAndroid
              style={{ width: "100%", height: "100%" }}
            />
          </TouchableOpacity>
        </View>

        {/* ── Nutrition Promo Card (not purchased — stays here) ── */}
        {!nutritionPurchased && (
          <View
            style={[styles.section, { marginTop: 5, paddingHorizontal: 6 }]}
          >
            <TouchableOpacity
              style={styles.nutriCard}
              onPress={
                Platform.OS === "android" ? handleNutritionPurchase : undefined
              }
              activeOpacity={0.9}
            >
              <View style={styles.nutriCardHeader}>
                <Text style={styles.nutriCardHeaderText}>
                  🔥 Start Your Fitness Journey Today
                </Text>
              </View>
              <View style={styles.nutriCardBody}>
                <Text style={styles.nutriCardBodyTitle}>
                  1:1 Expert Nutrition Program
                </Text>
                {Platform.OS !== "ios" && (
                  <Animated.View
                    style={[
                      styles.nutriLimitedBadgePos,
                      { transform: [{ rotate: badgeRotate }] },
                    ]}
                  >
                    <LinearGradient
                      colors={["#FF6900", "#FB2C36"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.nutriLimitedBadge}
                    >
                      <Ionicons name="flame" size={13} color="#fff" />
                      <Text style={styles.nutriLimitedBadgeText}>
                        Limited Offer
                      </Text>
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.shimmerOverlay,
                          { transform: [{ translateX: shimmerTranslate }] },
                        ]}
                      >
                        <LinearGradient
                          colors={[
                            "rgba(255,255,255,0)",
                            "rgba(255,255,255,0.45)",
                            "rgba(255,255,255,0)",
                          ]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={{ flex: 1 }}
                        />
                      </Animated.View>
                    </LinearGradient>
                  </Animated.View>
                )}
                <View style={styles.nutriBodyRow}>
                  <View style={styles.nutriCardBodyLeft}>
                    {[
                      "Personalized 30-Day Diet Plan",
                      "Expert Video Guidance",
                      "Whatsapp Chat Support",
                      "Progress Tracking",
                      "100 food scan credits free",
                    ].map((item) => (
                      <View key={item} style={styles.nutriBulletRow}>
                        <Text style={styles.nutriBulletDot}>•</Text>
                        <Text style={styles.nutriBulletText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.nutriCardBodyRight}>
                    <Image
                      source={require("../../../assets/images/home_content/nutrition.webp")}
                      style={styles.nutriCardImage}
                      contentFit="contain"
                    />
                  </View>
                </View>
              </View>
              <View style={styles.nutriCardFooter}>
                {Platform.OS !== "ios" && (
                  <>
                    <Text style={styles.nutriBatchText}>
                      Next batch starts in {getNextBatchHours()} hours{" "}
                      <Text style={styles.nutriSpotsText}>
                        ({nutritionSlots || 0} spots left)
                      </Text>
                    </Text>
                    <View style={styles.nutriPriceCard}>
                      <View style={styles.nutriSaveBadge}>
                        <Text style={styles.nutriSaveBadgeText}>
                          Save ₹3000
                        </Text>
                      </View>
                      <View style={styles.nutriPriceRow}>
                        <Text style={styles.nutriPrice}>₹1999</Text>
                        <Text style={styles.nutriPriceOld}> ₹4999</Text>
                      </View>
                      <TouchableOpacity
                        onPress={handleNutritionPurchase}
                        activeOpacity={0.85}
                        style={styles.nutriBtn}
                      >
                        <Text style={styles.nutriBtnText}>
                          Get My Diet Plan
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
                <View style={styles.nutriTrustedRow}>
                  <Text style={styles.nutriTrustedText}>
                    Trusted by 5K+ Users
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Section 2: Membership Plans ── */}
        {!noGyms &&
          (homeLoading ? (
            <View
              style={[
                styles.membershipSection,
                { marginTop: 20, paddingHorizontal: 14 },
              ]}
            >
              <SkeletonBox
                style={{ width: 160, height: 14, marginBottom: 14 }}
              />
              <View style={{ flexDirection: "row", gap: 12 }}>
                <SkeletonBox
                  style={{ width: 240, height: 190, borderRadius: 14 }}
                />
                <SkeletonBox
                  style={{ width: 240, height: 190, borderRadius: 14 }}
                />
              </View>
            </View>
          ) : (
            nearbyMemberships.length > 0 && (
              <View style={[styles.membershipSection, { marginTop: 20 }]}>
                <LinearGradient
                  colors={["#EBF5FF", "#FFFFFF"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.membershipHeadingCard}
                >
                  <TouchableOpacity
                    style={styles.sectionTitleRow}
                    onPress={goListAll}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.sectionHeading,
                        { marginBottom: 0, flex: 1, textAlign: "left" },
                      ]}
                    >
                      Membership Plans Near You
                    </Text>
                    <TouchableOpacity
                      style={styles.viewAllInline}
                      activeOpacity={0.7}
                      onPress={goListAll}
                    >
                      <Text style={styles.viewAll}>View all</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={14}
                        color="#007AFF"
                      />
                    </TouchableOpacity>
                  </TouchableOpacity>
                </LinearGradient>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.memGymScrollContent}
                >
                  {nearbyMemberships.map((gym) => (
                    <TouchableOpacity
                      key={gym.gym_id}
                      activeOpacity={0.88}
                      style={styles.memGymCardShadow}
                      onPress={() =>
                        router.push({
                          pathname: "/client/(membership)/payment",
                          params: {
                            plan_id: gym.plan_id.toString(),
                            gym_id: gym.gym_id.toString(),
                          },
                        })
                      }
                    >
                      <View style={styles.memGymCard}>
                        {/* Gym Image */}
                        <View style={styles.memGymImageWrap}>
                          <Image
                            source={{
                              uri:
                                gym.cover_pic ||
                                "https://fittbot-uploads.s3.ap-south-2.amazonaws.com/Gym_Studios/default_gym_mage.png",
                            }}
                            style={styles.memGymImage}
                            contentFit="cover"
                          />
                          {/* White curvature overlay at top of image */}
                          <View style={styles.memGymImageCurve} />
                        </View>

                        {/* Info */}
                        <View style={styles.memGymInfo}>
                          <View>
                            <Text style={styles.memGymName}>
                              {gym.gym_name?.length > 12
                                ? gym.gym_name.slice(0, 12) + "…"
                                : gym.gym_name}
                            </Text>
                            <View style={styles.memGymLocationRow}>
                              <Ionicons
                                name="location-outline"
                                size={11}
                                color="#4A5565"
                              />
                              <Text style={styles.memGymLocation}>
                                {gym.distance_km} km away
                              </Text>
                            </View>
                          </View>
                          <View style={styles.memGymPriceBadge}>
                            <Text style={styles.memGymPriceRupee}>₹</Text>
                            <Text style={styles.memGymPriceAmount}>
                              {gym.per_month_price}
                            </Text>
                            <Text style={styles.memGymPriceUnit}>/month</Text>
                          </View>
                        </View>

                        {/* Gradient Footer */}
                        <LinearGradient
                          colors={["#E19448", "#FFFFFF"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.memGymFooter}
                        >
                          <Text style={styles.memGymFooterText}>
                            Buy Now. Start Anytime. No Pressure.
                          </Text>
                        </LinearGradient>
                      </View>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )
          ))}

        {/* ── Arriving Soon Section ── */}
        {noGyms && (
          <View style={styles.arrivingSection}>
            {/* Row 1: text + lottie */}
            <View style={styles.arrivingContent}>
              <View style={styles.arrivingTextCol}>
                <Text style={styles.arrivingTitle}>
                  We'll Be Arriving{"\n"}Soon!
                </Text>
                <Text style={styles.arrivingSub}>
                  Partner gyms are coming to your area.Get ready to train
                  anytime, anywhere
                </Text>
              </View>
              <View style={styles.arrivingLottieCol}>
                <LottieView
                  source={require("../../../assets/gif/arriving.json")}
                  autoPlay
                  loop
                  style={styles.arrivingLottie}
                />
              </View>
            </View>
            {/* Row 2: button */}
            <TouchableOpacity
              style={[styles.arrivingBtn, gymRequested && { opacity: 0.5 }]}
              activeOpacity={0.85}
              disabled={gymRequested}
              onPress={async () => {
                if (!locationCoords) return;

                const res = await requestGymsAPI({
                  lat: locationCoords.lat,
                  lng: locationCoords.lng,
                });

                if (res?.status === 200) {
                  setGymRequested(true);
                  setGymRequestMsg(
                    res.already_requested
                      ? "We've already noted your request!"
                      : "Thanks! We'll notify you when gyms are available",
                  );
                }
              }}
            >
              <Text style={styles.arrivingBtnText}>
                Request Fymble Gyms in Your Area
              </Text>
            </TouchableOpacity>
            {gymRequestMsg ? (
              <View style={styles.gymRequestTooltip}>
                <Text style={styles.gymRequestTooltipText}>
                  {gymRequestMsg}
                </Text>
              </View>
            ) : null}
            {/* Row 3: need help */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => Linking.openURL("https://wa.me/9743971315")}
              style={{ alignSelf: "center", marginTop: 10 }}
            >
              <Text style={styles.arrivingHelpText}>Need help?</Text>
            </TouchableOpacity>
          </View>
        )}

        <Footer />
      </Animated.ScrollView>

      {/* Daily Pass Promo Modal */}
      {showDailyPassModal && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setShowDailyPassModal(false)}
        >
          <View style={styles.modalOverlay}>
            {/* Bottom sheet card */}
            <View
              style={[styles.modalCard, { paddingBottom: 32 + insets.bottom }]}
            >
              {/* Floating image — centered on top border */}
              <View style={styles.modalImageWrap} pointerEvents="none">
                <Image
                  source={require("../../../assets/images/home_content/passbelow.webp")}
                  style={styles.modalCardsImage}
                  contentFit="contain"
                />
              </View>

              {/* Close button */}
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setShowDailyPassModal(false)}
              >
                <Ionicons name="close" size={18} color="#555" />
              </TouchableOpacity>

              {/* Body — starts below image */}
              <View style={styles.modalBody}>
                {/* High demand badge */}
                <View style={styles.modalDemandRow}>
                  <Text style={styles.modalDemandText}>
                    🔥 High demand in {locationArea || "your area"}
                  </Text>
                </View>

                {/* Today Only card */}
                <View style={styles.modalTodayCard}>
                  <Text style={styles.modalTodayLabel}>Today Only</Text>
                  {/* Inner price pill */}
                  <View style={styles.modalPricePill}>
                    <MaskedText
                      bg1="#1364D7"
                      bg2="#8F32A1"
                      text="₹49"
                      textStyle={styles.modalSalePrice}
                      extra={false}
                    />
                    <Text style={styles.modalOriginalPrice}>₹199</Text>
                  </View>
                </View>

                <Text style={styles.modalTerms}>
                  New users only • {passesLeft} passes available
                </Text>

                {/* CTA gradient button */}
                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={() => {
                    setShowDailyPassModal(false);
                    goListGyms();
                  }}
                >
                  <LinearGradient
                    colors={["#1364D7", "#8F32A1"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.modalCta}
                  >
                    <Text style={styles.modalCtaText}>Book Your Pass Now</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Refer a Friend Modal */}
      {showReferModal && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setShowReferModal(false)}
        >
          <View style={styles.modalOverlay}>
            {/* Bottom sheet card */}
            <View
              style={[
                styles.referModalCard,
                { paddingBottom: 24 + insets.bottom },
              ]}
            >
              {/* Close button */}
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setShowReferModal(false)}
              >
                <Ionicons name="close" size={18} color="#555" />
              </TouchableOpacity>

              {/* Body */}
              <View style={styles.referModalBody}>
                {/* Referral image inside the modal */}
                <Image
                  source={require("../../../assets/images/refer/referral.webp")}
                  style={styles.referModalImage}
                  contentFit="contain"
                />

                <Text style={styles.referModalTitle}>
                  Refer a Friend to Fymble
                </Text>
                <Text style={styles.referModalReward}>Get ₹100</Text>
                <Text style={styles.referModalDesc}>
                  Your friend gets ₹100 Fymble Cash on{"\n"}signup using your
                  referral code
                </Text>

                {/* WhatsApp CTA button */}
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={styles.referWhatsappButton}
                  onPress={() => {
                    setShowReferModal(false);
                    handleShareReferral();
                  }}
                >
                  <LinearGradient
                    colors={["#D89319", "#E6B136"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.referWhatsappGradient}
                  >
                    <Image
                      source={require("../../../assets/images/refer/wa.png")}
                      style={{ width: 22, height: 22 }}
                      contentFit="contain"
                    />
                    <Text style={styles.referWhatsappText}>
                      Invite via WhatsApp
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* Reward Program Modal */}
      {showRewardModal && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setShowRewardModal(false)}
        >
          <View style={styles.modalOverlay}>
            {/* Bottom sheet card */}
            <View
              style={[
                styles.referModalCard,
                { paddingBottom: 24 + insets.bottom },
              ]}
            >
              {/* Close button */}
              <TouchableOpacity
                style={styles.modalClose}
                onPress={() => setShowRewardModal(false)}
              >
                <Ionicons name="close" size={18} color="#555" />
              </TouchableOpacity>

              {/* Body */}
              <View style={styles.referModalBody}>
                {/* iPhone image inside the modal */}
                <Image
                  source={require("../../../assets/images/refer/iphone.webp")}
                  style={styles.referModalImage}
                  contentFit="contain"
                />

                <Text style={styles.referModalTitle}>
                  Don't Miss This Limited Time Reward
                </Text>
                <Text style={styles.referModalReward}>
                  Win iPhone 17 Pro Max
                </Text>
                <Text style={styles.referModalDesc}>
                  Book Daily Pass, Join Fitness Classes, or Refer{"\n"}friends
                  to earn more entries daily.
                </Text>

                {/* View Rewards CTA button */}
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={styles.rewardCtaButton}
                  onPress={() => {
                    setShowRewardModal(false);
                    goRewardProgram();
                  }}
                >
                  <Image
                    source={require("../../../assets/images/contest/reward_box.webp")}
                    style={{ width: 26, height: 26 }}
                    contentFit="contain"
                  />
                  <Text style={styles.rewardCtaText}>View Rewards</Text>
                  <Ionicons name="arrow-forward" size={18} color="#B8860B" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ── Join Nutrition Session Modal ──────────────────────────────────── */}
      {joinSessionModal.visible && (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() =>
            setJoinSessionModal((s) => ({ ...s, visible: false }))
          }
          statusBarTranslucent
        >
          <View style={styles.joinModalOverlay}>
            <View style={styles.joinModalContent}>
              {joinSessionModal.type === "no_link" && (
                <>
                  <View style={styles.joinModalIconWrap}>
                    <Ionicons name="time-outline" size={36} color="#007AFF" />
                  </View>
                  <Text style={styles.joinModalTitle}>
                    Link Not Yet Available
                  </Text>
                  <Text style={styles.joinModalMessage}>
                    {joinSessionModal.message}
                  </Text>
                </>
              )}
              {joinSessionModal.type === "not_started" && (
                <>
                  <View
                    style={[
                      styles.joinModalIconWrap,
                      { backgroundColor: "#EEF6FF" },
                    ]}
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={36}
                      color="#007AFF"
                    />
                  </View>
                  <Text style={styles.joinModalTitle}>
                    Session Not Started Yet
                  </Text>
                  <Text style={styles.joinModalMessage}>
                    {joinSessionModal.message}
                  </Text>
                </>
              )}
              {joinSessionModal.type === "expired" && (
                <>
                  <View
                    style={[
                      styles.joinModalIconWrap,
                      { backgroundColor: "#FFF0F0" },
                    ]}
                  >
                    <Ionicons
                      name="close-circle-outline"
                      size={36}
                      color="#FF5757"
                    />
                  </View>
                  <Text style={[styles.joinModalTitle, { color: "#FF5757" }]}>
                    Session Expired
                  </Text>
                  <Text style={styles.joinModalMessage}>
                    {joinSessionModal.message}
                  </Text>
                </>
              )}
              {joinSessionModal.type === "not_found" && (
                <>
                  <View
                    style={[
                      styles.joinModalIconWrap,
                      { backgroundColor: "#FFF0F0" },
                    ]}
                  >
                    <Ionicons
                      name="alert-circle-outline"
                      size={36}
                      color="#FF5757"
                    />
                  </View>
                  <Text style={[styles.joinModalTitle, { color: "#FF5757" }]}>
                    Booking Not Found
                  </Text>
                  <Text style={styles.joinModalMessage}>
                    {joinSessionModal.message}
                  </Text>
                </>
              )}
              {(joinSessionModal.startTime || joinSessionModal.bookingDate) && (
                <View style={styles.joinModalTimeBox}>
                  {joinSessionModal.bookingDate && (
                    <Text style={styles.joinModalTimeText}>
                      📅 {joinSessionModal.bookingDate}
                    </Text>
                  )}
                  {joinSessionModal.startTime && joinSessionModal.endTime && (
                    <Text style={styles.joinModalTimeText}>
                      🕐 {joinSessionModal.startTime} –{" "}
                      {joinSessionModal.endTime}
                    </Text>
                  )}
                </View>
              )}
              <TouchableOpacity
                style={styles.joinModalCloseBtn}
                onPress={() =>
                  setJoinSessionModal((s) => ({ ...s, visible: false }))
                }
              >
                <Text style={styles.joinModalCloseBtnText}>Got it</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* No Credits Modal */}
      {noCreditsVisible && (
        <Modal
          visible
          transparent
          animationType="fade"
          onRequestClose={() => setNoCreditsVisible(false)}
          statusBarTranslucent
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setNoCreditsVisible(false)}
          >
            <View
              style={[
                styles.noCreditsSheet,
                { paddingBottom: 28 + insets.bottom },
              ]}
            >
              <Text style={styles.noCreditsTitle}>Not Enough Credits</Text>
              <Text style={styles.noCreditsSubtitle}>
                You don't have enough AI credits to scan food.
              </Text>
              {Platform.OS !== "ios" && (
                <TouchableOpacity
                  style={styles.noCreditsBtn}
                  activeOpacity={0.85}
                  onPress={() => {
                    setNoCreditsVisible(false);
                    router.push("/client/credits");
                  }}
                >
                  <LinearGradient
                    colors={["#6A92DF", "#4365A7"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.noCreditsBtnGradient}
                  >
                    <Text style={styles.noCreditsBtnText}>
                      Purchase Credits
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.noCreditsDismiss}
                onPress={() => setNoCreditsVisible(false)}
              >
                <Text style={styles.noCreditsDismissText}>Dismiss</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* ── Nutrition Payment Processing Modal ── */}
      {nutriPayProcessing && (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() => {}}
          statusBarTranslucent
        >
          <View style={styles.joinModalOverlay}>
            <View style={styles.joinModalContent}>
              <ActivityIndicator size="large" color="#28A745" />
              <Text
                style={[
                  styles.joinModalTitle,
                  { marginTop: 16, color: "#333" },
                ]}
              >
                Processing Payment
              </Text>
              {nutriPayStep ? (
                <Text style={styles.joinModalMessage}>{nutriPayStep}</Text>
              ) : null}
            </View>
          </View>
        </Modal>
      )}

      {/* ── Nutrition Purchase Success Modal — Book Your Slot ── */}
      {nutriPaySuccess && (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() => {
            setNutriPaySuccess(false);
            fetchAll();
          }}
          statusBarTranslucent
        >
          <View style={styles.joinModalOverlay}>
            <View style={styles.joinModalContent}>
              <View
                style={[
                  styles.joinModalIconWrap,
                  { backgroundColor: "#F0FFF4" },
                ]}
              >
                <Ionicons name="checkmark-circle" size={48} color="#28A745" />
              </View>
              <Text style={[styles.joinModalTitle, { color: "#28A745" }]}>
                Purchase Successful!
              </Text>
              <Text style={styles.joinModalMessage}>
                Your nutrition package with 4 sessions is active. Book your
                first session now to get started!
              </Text>
              <TouchableOpacity
                style={[styles.nutriJoinBtn, { marginTop: 16, width: "100%" }]}
                activeOpacity={0.85}
                onPress={() => {
                  setNutriPaySuccess(false);
                  fetchAll();
                  router.push("/client/nutritionBooking");
                }}
              >
                <Text style={styles.nutriJoinBtnText}>Book Your Slot Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ marginTop: 12, paddingVertical: 8 }}
                activeOpacity={0.7}
                onPress={() => {
                  setNutriPaySuccess(false);
                  fetchAll();
                }}
              >
                <Text
                  style={{ color: "#888", fontSize: 14, fontWeight: "500" }}
                >
                  I'll book later
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}

      {/* ── Nutrition Purchase Failed Modal ── */}
      {nutriPayFailed && (
        <Modal
          animationType="fade"
          transparent
          visible
          onRequestClose={() => setNutriPayFailed(false)}
          statusBarTranslucent
        >
          <View style={styles.joinModalOverlay}>
            <View style={styles.joinModalContent}>
              <View
                style={[
                  styles.joinModalIconWrap,
                  { backgroundColor: "#FFF0F0" },
                ]}
              >
                <Ionicons name="close-circle" size={48} color="#FF5757" />
              </View>
              <Text style={[styles.joinModalTitle, { color: "#FF5757" }]}>
                Payment Failed
              </Text>
              <Text style={styles.joinModalMessage}>
                Payment could not be processed. Please try again.
              </Text>
              <TouchableOpacity
                style={[styles.nutriJoinBtn, { marginTop: 16, width: "100%" }]}
                activeOpacity={0.85}
                onPress={() => setNutriPayFailed(false)}
              >
                <Text style={styles.nutriJoinBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const isTablet = width >= 600;
const bookCardWidth = (width - 30) / 2;
const featureImageSize = isTablet ? 160 : width * 0.32;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fcfcfc",
    marginBottom: 0,
  },
  scrollView: {
    flex: 1,
  },
  // ── Arriving Soon ──
  arrivingSection: {
    backgroundColor: "#FFF4E9",
    marginHorizontal: 12,
    marginTop: 16,
    borderRadius: 16,
    overflow: "hidden",
    padding: 18,
  },
  arrivingContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  arrivingTextCol: {
    width: "60%",
    paddingRight: 8,
  },
  arrivingLottieCol: {
    width: "40%",
    alignItems: "center",
    justifyContent: "center",
  },
  arrivingLottie: {
    width: "140%",
    aspectRatio: 847 / 491,
  },
  arrivingTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#452300",
    lineHeight: 28,
    marginBottom: 8,
  },
  arrivingSub: {
    fontSize: 12,
    color: "#A25100",
    lineHeight: 19,
  },
  arrivingBtn: {
    backgroundColor: "#FFD9B3",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
    marginTop: 14,
  },
  arrivingBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3B1A00",
    textAlign: "center",
  },
  gymRequestTooltip: {
    marginTop: 8,
    backgroundColor: "#1A1A1A",
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    alignSelf: "center",
  },
  gymRequestTooltipText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "500",
    textAlign: "center",
  },
  arrivingHelpText: {
    fontSize: 13,
    color: "#3B1A00",
    textDecorationLine: "underline",
    textAlign: "center",
  },
  // ── Fitness Classes Banner First (screenshot-matched) ──
  fitnessClassBannerFirst: {
    flexDirection: "row",
    backgroundColor: "#C7DAFF",
    marginBottom: 4,
    overflow: "hidden",
    minHeight: 110,
    alignItems: "center",
  },
  fitnessClassBannerLeft: {
    flex: 1,
    paddingVertical: 18,
    paddingLeft: 18,
    paddingRight: 8,
    justifyContent: "center",
  },
  fitnessClassBannerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0e2b65",
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  fitnessClassBannerSub: {
    fontSize: 12,
    fontWeight: "500",
    color: "#0e2b65",
    lineHeight: 17,
    marginBottom: 12,
  },
  fitnessClassBannerPricePill: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderColor: "#4A5BA8",
    borderWidth: 1,
  },
  fitnessClassBannerPriceText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4A5BA8",
  },
  fitnessClassBannerImageWrap: {
    width: 170,
    alignSelf: "stretch",
    overflow: "hidden",
    position: "relative",
  },

  // ── Fitness Classes Banner (below location header) ──
  fitnessClassBanner: {
    alignItems: "center",
    paddingBottom: 14,
    height: 170,
    position: "relative",
  },
  fitnessClassBannerScanner: {
    alignItems: "center",
    paddingBottom: 14,
    height: 135,
    position: "relative",
  },
  fitnessClassPricePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#4A5BA8",
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 20,
    gap: 8,
  },
  fitnessClassPriceAmount: {
    fontSize: 36,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: -1,
  },
  fitnessClassPriceLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
    lineHeight: 18,
    fontStyle: "italic",
  },
  fitnessClassBannerText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#3D3F69",
    textAlign: "center",
    // marginTop: -20,
    position: "absolute",
    bottom: 40,
  },

  // ── First-Time Welcome Credits Banner ──
  welcomeCreditCard: {
    marginHorizontal: 12,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 18,
    elevation: 6,
    shadowColor: "#1364D7",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    overflow: Platform.OS === "android" ? "hidden" : "visible",
  },
  welcomeCreditCardBooking: {
    marginHorizontal: 12,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: 18,
    overflow: Platform.OS === "android" ? "hidden" : "visible",
  },
  welcomeCreditGradient: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    overflow: "hidden",
  },
  welcomeCreditClose: {
    position: "absolute",
    top: 10,
    right: 12,
    zIndex: 10,
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: 20,
    padding: 4,
  },
  welcomeCreditTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },

  welcomeCreditSparkle: {
    fontSize: 14,
  },
  welcomeCreditTag: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    overflow: "hidden",
  },
  welcomeCreditTagBooking: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    backgroundColor: "rgba(255, 255, 255, 0.62)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
    overflow: "hidden",
  },
  welcomeCreditTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#ffffff",
    marginBottom: 8,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  welcomeCreditHighlight: {
    color: "#FFD700",
    fontWeight: "900",
  },
  welcomeCreditSub: {
    fontSize: 13,
    color: "rgba(255,255,255,0.85)",
    lineHeight: 19,
    marginBottom: 16,
  },
  welcomeCreditPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 16,
    gap: 6,
  },
  welcomeCreditPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1364D7",
  },
  noCreditsSheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    marginHorizontal: 24,
    paddingHorizontal: 28,
    paddingTop: 28,
    alignItems: "center",
  },
  noCreditsTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 10,
    textAlign: "center",
  },
  noCreditsSubtitle: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  noCreditsBtn: {
    width: "100%",
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 10,
  },
  noCreditsBtnGradient: {
    paddingVertical: 14,
    alignItems: "center",
  },
  noCreditsBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  noCreditsDismiss: {
    paddingVertical: 10,
  },
  noCreditsDismissText: {
    fontSize: 14,
    color: "#888",
  },

  // ── Flash Deals on Daily Pass ──
  flashSection: {
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 4,
  },
  flashHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  flashIcon: {
    fontSize: 14,
    color: "#FF5757",
    marginRight: 2,
  },
  flashLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FF5757",
  },
  flashHeadingText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  flashCardShadow: {
    borderRadius: 14,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    backgroundColor: "#fff",
    overflow: Platform.OS === "android" ? "hidden" : "visible",
  },
  flashCard: {
    width: "100%",
    height: Math.round((width - 24) * 0.36),
    borderRadius: 14,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
  },
  flashCardImage: {
    borderRadius: 14,
    // image sits in right 85%, left 15% is transparent
    left: "10%",
    width: "90%",
    height: "100%",
  },
  flashCardContent: {
    width: "55%",
    paddingLeft: 14,
    paddingVertical: 14,
    zIndex: 2,
  },
  flashCardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 4,
  },
  flashCardSub: {
    fontSize: 11,
    color: "#555",
    lineHeight: 16,
    marginBottom: 3,
  },
  flashFromPrice: {
    fontSize: 11,
    color: "#333",
    marginBottom: 2,
    marginLeft: 26,
    marginTop: 10,
  },
  flashFromPriceHighlight: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FF5757",
  },

  // ── Section wrapper ──
  section: {
    paddingHorizontal: 10,
    paddingTop: 16,
    backgroundColor: "#ffffff",
  },
  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  sectionHeadingLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E0E0E0",
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
    textAlign: "center",
    marginBottom: 0,
    marginHorizontal: 10,
  },

  // ── Trending Classes Timer banner ──
  trendingTimerBanner: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 0,
    marginBottom: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  trendingTimerFire: {
    fontSize: 14,
    marginRight: 4,
  },
  trendingTimerLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },
  trendingTimerDigits: {
    fontSize: 16,
    color: "#FFFFFF",
    fontFamily: Platform.OS === "android" ? "AdvancedDotDigital" : undefined,
    fontWeight: Platform.OS === "ios" ? "700" : "400",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1.5,
    marginLeft: 10,
  },

  // ── Book Fitness row ──
  bookRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
  },
  bookCard: {
    width: bookCardWidth,
    borderRadius: 12,
    backgroundColor: "#fff",
    overflow: "hidden",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    borderWidth: Platform.OS === "ios" ? 1 : 0,
    borderColor: "#eee",
  },
  bookCardImage: {
    width: "100%",
    height: isTablet ? 180 : bookCardWidth * 0.9,
    // borderRadius: 10,
  },
  bookCardMeta: {
    padding: 8,
    paddingBottom: 10,
  },
  bookCardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  bookCardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1A1A",
    flex: 1,
    marginRight: 3,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 3,
  },
  priceText: {
    fontSize: 11,
    color: "#555",
  },
  // Shadow wrapper — no overflow:hidden so iOS shadow renders cleanly
  priceBadgeShadow: {
    borderRadius: 4,
    marginVertical: 2,
  },
  // Actual badge — overflow:hidden clips the shimmer, safe because shadow is on parent
  priceBadge: {
    backgroundColor: "#FF5757",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
    overflow: "hidden",
  },
  priceBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#fff",
  },
  bookCardSub: {
    fontSize: 10,
    color: "#888",
    lineHeight: 14,
    textAlign: "left",
  },

  // ── Membership / Fitness Classes section ──
  membershipSection: {
    paddingBottom: 20,
    marginTop: 20,
    backgroundColor: "#ffffff",
  },
  membershipHeadingCard: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  viewAll: {
    fontSize: 13,
    color: "#007AFF",
    fontWeight: "500",
  },
  membershipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  membershipCard: {
    flex: 1,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#000",
    position: "relative",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
  },
  membershipCardImage: {
    width: "100%",
    aspectRatio: 1,
  },
  membershipCardOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  membershipCardLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
    textAlign: "center",
  },
  viewAllBtn: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  viewAllInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  // ── Membership Gym Cards (horizontal scroll) ──
  memGymScrollContent: {
    paddingHorizontal: 14,
    paddingBottom: 6,
    gap: 12,
  },
  memGymCardShadow: {
    borderRadius: 14,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    backgroundColor: "#fff",
  },
  memGymCard: {
    width: 240,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  memGymImageWrap: {
    height: 130,
    position: "relative",
    overflow: "hidden",
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  memGymImage: {
    width: "100%",
    height: "100%",
  },
  // White curved overlay at bottom of image (gives the slight curvature white effect)
  memGymImageCurve: {
    position: "absolute",
    bottom: -14,
    left: -0,
    right: -0,
    height: 26,
    backgroundColor: "#fff",
    borderTopLeftRadius: 100,
    borderTopRightRadius: 100,
  },
  memGymTrendingBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    overflow: "hidden",
  },
  memGymTrendingText: {
    fontSize: 11,
    fontWeight: "700",
    marginLeft: 3,
    zIndex: 1,
  },
  memGymInfo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 3,
  },
  memGymName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0A0A0A",
    marginBottom: 3,
  },
  memGymLocationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginBottom: 8,
  },
  memGymLocation: {
    fontSize: 11,
    color: "#4A5565",
    fontWeight: "400",
  },
  memGymPriceBadge: {
    flexDirection: "row",
    alignItems: "baseline",
    backgroundColor: "#FF5757",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: "flex-start",
  },
  memGymPriceRupee: {
    fontSize: 11,
    color: "#fff",
    fontWeight: "700",
  },
  memGymPriceAmount: {
    fontSize: 14,
    color: "#fff",
    fontWeight: "800",
  },
  memGymPriceUnit: {
    fontSize: 9,
    color: "#fddfdf",
    fontWeight: "500",
    marginLeft: 1,
  },
  memGymFooter: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
  },
  memGymFooterText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#5E2F00",
    letterSpacing: 0.1,
  },

  // ── Feature cards (Nutrition & Scanner) ──
  featureCard: {
    height: 130,
    borderRadius: 14,
    overflow: "visible",
    paddingTop: 20,
    position: "relative",
    marginBottom: 5,
  },
  featureCardInner: {
    flexDirection: "row",
    alignItems: "center",
    height: "100%",
    borderRadius: 14,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  featureCardLeft: {
    maxWidth: "65%",
    justifyContent: "center",
  },
  featureCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 4,
    lineHeight: 20,
  },
  featureCardSub: {
    fontSize: 11,
    color: "#777",
    lineHeight: 16,
    marginBottom: 10,
  },
  featureBtnShadow: {
    borderRadius: 8,
    alignSelf: "flex-start",
    elevation: 4,
    shadowColor: "#000000",
    shadowOffset: { width: 5.9, height: 5.9 },
    shadowOpacity: 0.192,
    shadowRadius: 4.35,
  },
  featureBtn: {
    backgroundColor: "#FF5757",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    alignSelf: "flex-start",
  },
  scanBtn: {
    backgroundColor: "#FF5757",
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 10,
  },
  featureBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
  },
  featureCardImageContainer: {
    position: "absolute",
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  featureCardImage: {
    width: featureImageSize,
    height: featureImageSize * 1.2,
  },
  // ── Promo cards (Nutrition & Scanner) ──
  promoCard: {
    flexDirection: "row",
    borderRadius: 14,
    backgroundColor: "#fff",
    overflow: "hidden",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    marginBottom: 4,
    minHeight: 110,
    borderWidth: Platform.OS === "ios" ? 1 : 0,
    borderColor: "#eee",
  },
  promoCardLeft: {
    flex: 1,
    padding: 16,
    paddingRight: 10,
    justifyContent: "center",
    paddingVertical: 10,
  },
  promoCardTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 2,
    lineHeight: 21,
  },
  promoCardSub: {
    fontSize: 11,
    color: "#777",
    lineHeight: 17,
    marginBottom: 0,
  },
  promoCardSubBelow: {
    color: "rgba(0,0,0,0.8)",
    fontSize: 11,
    marginBottom: 8,
    fontWeight: 500,
  },
  promoCardImageWrap: {
    width: width * 0.42,
    justifyContent: "flex-end",
    alignItems: "flex-end",
    overflow: "hidden",
  },
  promoCardImageWrapMobile: {
    width: width * 0.33,
    justifyContent: "flex-end",
    alignItems: "flex-end",
    overflow: "hidden",
  },
  promoCardImage: {
    width: 146,
    height: 146,
  },
  promoCardImageMobile: {
    width: 120,
    height: 120,
  },

  // ── Nutrition Card ──
  nutriCard: {
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    marginBottom: 4,
    borderWidth: Platform.OS === "ios" ? 1 : 0,
    borderColor: "#ddd",
  },
  nutriCardHeader: {
    backgroundColor: "#F4FAFF",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    marginBottom: 14,
    alignItems: "center",
  },
  nutriCardHeaderText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1A1A",
    textAlign: "center",
  },
  nutriCardBody: {
    backgroundColor: "#F4FAFF",
    marginHorizontal: 12,
    borderRadius: 12,
    padding: 12,
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "#D9ECFF",
    paddingHorizontal: 8,
    paddingBottom: 4,
    overflow: "visible",
  },
  nutriLimitedBadgePos: {
    position: "absolute",
    top: -12,
    right: -4,
    zIndex: 10,
  },
  nutriLimitedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    overflow: "hidden",
  },
  nutriLimitedBadgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  nutriPriceCard: {
    backgroundColor: "#F4FAFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D9ECFF",
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 10,
    alignItems: "center",
    width: "90%",
    overflow: "visible",
    marginTop: 6,
  },
  nutriSaveBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    backgroundColor: "#2B9E55",
    borderBottomLeftRadius: 20,
    borderTopRightRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    zIndex: 10,
  },
  nutriSaveBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
  },
  nutriCardBodyLeft: {
    width: "60%",
    paddingRight: 8,
  },
  nutriCardBodyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 2,
    marginLeft: 0,
  },
  nutriBulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 2,
  },
  nutriBulletDot: {
    fontSize: 12,
    color: "#555",
    marginRight: 4,
    lineHeight: 18,
  },
  nutriBulletText: {
    fontSize: 12,
    color: "#555",
    lineHeight: 18,
  },
  nutriCardBodyRight: {
    width: "40%",
  },
  nutriCardImage: {
    width: 140,
    height: 120,
    marginBottom: -6,
  },
  nutriCardFooter: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 14,
    alignItems: "center",
    overflow: "visible",
  },
  nutriBatchText: {
    fontSize: 12,
    color: "#444",
    marginBottom: 4,
    textAlign: "center",
  },
  nutriSpotsText: {
    color: "#E53935",
    fontWeight: "600",
  },
  nutriPriceRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  nutriPrice: {
    fontSize: 26,
    fontWeight: "800",
    color: "#1A1A1A",
  },
  nutriPriceOld: {
    fontSize: 14,
    color: "#999",
    textDecorationLine: "line-through",
    marginLeft: 6,
    alignSelf: "flex-end",
    marginBottom: 2,
  },
  nutriBtn: {
    backgroundColor: "#FF5757",
    borderRadius: 30,
    paddingVertical: 8,
    paddingHorizontal: 20,
    alignItems: "center",
    width: "75%",
  },
  nutriBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  nutriTrustedText: {
    fontSize: 12,
    fontWeight: "bold",
  },

  // ── Location Header ──
  locationHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#C7DAFF",
    paddingHorizontal: 14,
    paddingBottom: 15,
    paddingTop: 8,
  },
  locationLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    marginRight: 10,
    minWidth: 0,
  },
  locationArea: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1A1A",
    lineHeight: 20,
  },
  locationAddressText: {
    fontSize: 11,
    color: "#666",
    lineHeight: 15,
    marginTop: 1,
  },
  locationAreaDenied: {
    color: "#4A4A4A",
    fontWeight: "600",
  },
  locationEnableRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 1,
  },
  locationEnableText: {
    fontSize: 11,
    color: "#FF5757",
    fontWeight: "600",
    lineHeight: 15,
  },
  locationRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  earnBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#C7DAFF",
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 5,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    position: "relative",
  },
  sparkleIcon: {
    position: "absolute",
    top: -10,
    right: 10,
  },
  earnIcon: {
    width: 22,
    height: 22,
  },
  earnLabel: {
    fontSize: 10,
    color: "#525252",
    lineHeight: 13,
  },
  earnAmount: {
    fontSize: 12,
    fontWeight: "700",
    color: "#191919",
    lineHeight: 15,
  },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#C7DAFF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: "#94AEE0",
  },

  // ── Section title row with inline View all ──
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitleText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
  },
  viewAllInline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingLeft: 16,
  },

  // ── Trending Workouts cards ──
  trendingScrollContent: {
    paddingBottom: 8,
    paddingRight: 12,
    gap: 10,
  },
  trendingCardShadow: {
    width: (width - 30) / 2,
    borderRadius: 14,
  },
  trendingCard: {
    width: "100%",
    borderRadius: 14,
    overflow: "hidden",
  },
  trendingCardBg: {
    width: "100%",
    height: Math.round(((width - 32 - 10) / 2) * 0.7),
    justifyContent: "space-between",
  },
  trendingCardTop: {
    zIndex: 1,
    paddingTop: 10,
    paddingLeft: 10,
  },
  trendingCardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#000000",
    marginBottom: 2,
  },
  trendingCardSlots: {
    fontSize: 11,
    color: "rgba(0,0,0,0.85)",
  },
  trendingCardBottom: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    zIndex: 1,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 10,
  },
  trendingStartAt: {
    fontSize: 11,
    color: "rgba(0,0,0,0.85)",
    marginBottom: 2,
  },
  trendingTimeRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  trendingTime: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FF5757",
  },
  trendingPriceText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FF5757",
  },
  categoryPillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    marginHorizontal: 12,
  },
  categoryPill: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#1A1A1A",
  },
  categoryPillViewAll: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#2564eb7c",
    borderRadius: 8,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  categoryPillViewAllText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#2563EB",
  },

  freeBadge: {
    backgroundColor: "#22C55E",
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: "flex-start",
    marginBottom: 6,
  },
  freeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#fff",
  },

  // ── Skeleton ──
  skeletonBox: {
    backgroundColor: "#E0E0E0",
    borderRadius: 8,
    opacity: 0.6,
  },

  // ── Shimmer overlay (inside ShimmerBadge) ──
  shimmerOverlay: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 30,
  },
  shimmerBadgeWrapper: {
    alignSelf: "flex-start",
  },
  shimmerBadgeInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  priceBadgeTextSm: {
    fontSize: 12,
    fontWeight: "700",
    color: "#fff",
  },

  // ── Location header ──
  locationAreaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  locationIcon: {
    marginTop: 1,
    marginRight: 4,
  },

  // ── Trending cards ──
  trendingTimeIcon: {
    marginRight: 3,
  },
  trendingPricePill: {
    borderWidth: 1,
    borderColor: "#FF5757",
    backgroundColor: "#FFF",
    paddingHorizontal: 6,
    borderRadius: 4,
    paddingVertical: 2,
  },

  // ── Nutrition card ──
  nutriBodyRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  nutriTrustedRow: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  nutriCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FF5757",
    borderRadius: 30,
    paddingVertical: 8,
    paddingHorizontal: 24,
    marginTop: 10,
  },
  nutriCallBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },

  joinModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
  },

  // ── Daily Pass Promo Modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    width: "100%",
    backgroundColor: "#E2F4FD",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 80, // space for the floating image
    alignItems: "center",
  },
  modalImageWrap: {
    position: "absolute",
    top: -70,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  modalCardsImage: {
    width: 220,
    height: 150,
  },
  modalClose: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 20,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 4,
  },
  modalBody: {
    width: "100%",
    paddingHorizontal: 20,
    alignItems: "center",
  },
  modalDemandRow: {
    marginBottom: 16,
  },
  modalDemandText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: "#1a1a2e",
  },
  // White outer card for "Today Only"
  modalTodayCard: {
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 16,
    paddingVertical: 8,
    paddingHorizontal: 20,
    alignItems: "center",
    marginBottom: 12,
  },
  modalTodayLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1a1a2e",
    marginBottom: 10,
  },
  // Inner pill with 1364D7 at 5% opacity
  modalPricePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(19,100,215,0.05)",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  modalSalePrice: {
    fontSize: 24,
    fontWeight: "800",
    color: "#000",
  },
  modalOriginalPrice: {
    fontSize: 18,
    fontWeight: "500",
    color: "#999",
    textDecorationLine: "line-through",
  },
  modalTerms: {
    fontSize: 12,
    color: "#000000",
    marginBottom: 20,
  },
  modalCta: {
    width: width - 40,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  modalCtaText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.3,
  },

  // ── Refer a Friend Modal ──
  referModalCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    alignItems: "center",
  },
  referModalBody: {
    width: "100%",
    paddingHorizontal: 24,
    alignItems: "center",
  },
  referModalImage: {
    width: 180,
    height: 180,
    alignSelf: "center",
    marginBottom: 4,
  },
  referModalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1a1a1a",
    textAlign: "center",
  },
  referModalReward: {
    fontSize: 26,
    fontWeight: "800",
    color: "#E6A800",
    textAlign: "center",
    marginTop: 4,
  },
  referModalDesc: {
    fontSize: 13,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 22,
  },
  referWhatsappButton: {
    width: "100%",
    borderRadius: 10,
    overflow: "hidden",
  },
  referWhatsappGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 10,
    borderRadius: 10,
  },
  referWhatsappText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  rewardCtaButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#FFF7E0",
    borderWidth: 1,
    borderColor: "#F3DFA2",
  },
  rewardCtaText: {
    color: "#B8860B",
    fontSize: 15,
    fontWeight: "700",
  },

  // ── Nutrition Status Cards (purchased states) ──
  nutriStatusCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 18,
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: "#EEF0F4",
    paddingBottom: 6,
    marginBottom: 10,
  },
  nutriStatusHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  nutriStatusIcon: {
    width: 22,
    height: 22,
    marginRight: 8,
  },
  nutriStatusTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#444",
  },
  nutriStatusDateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  nutriStatusDate: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1A1A1A",
  },
  nutriStatusSub: {
    fontSize: 13,
    color: "#666",
    marginBottom: 10,
  },
  nutriJoinBtn: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  nutriJoinBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  joinModalContent: {
    width: "85%",
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    elevation: 8,
  },
  joinModalIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#EEF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  joinModalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 8,
    textAlign: "center",
  },
  joinModalMessage: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 16,
  },
  joinModalTimeBox: {
    backgroundColor: "#F5F7FA",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    width: "100%",
    marginBottom: 20,
    gap: 4,
  },
  joinModalTimeText: {
    fontSize: 13,
    color: "#444",
    textAlign: "center",
  },
  joinModalCloseBtn: {
    backgroundColor: "#007AFF",
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 40,
    alignItems: "center",
    width: "100%",
  },
  joinModalCloseBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "700",
  },
  nutriPlanInProgressTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1A1A",
    lineHeight: 22,
    marginBottom: 6,
  },
  nutriProgressBarBg: {
    height: 8,
    backgroundColor: "#E8EDF5",
    borderRadius: 4,
    overflow: "hidden",
    marginVertical: 4,
  },
  nutriProgressBarFill: {
    width: "60%",
    height: "100%",
    backgroundColor: "#007AFF",
    borderRadius: 4,
  },
  nutriViewPlanBtn: {
    backgroundColor: "#28A745",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  nutriViewPlanBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  dietPlanRowCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginVertical: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: "#EEF0F4",
  },
  dietPlanRowIcon: {
    width: 22,
    height: 22,
    marginRight: 10,
  },
  dietPlanRowText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  dietPlanRowArrow: {
    fontSize: 22,
    color: "#28A745",
    fontWeight: "700",
    marginLeft: 8,
  },
});

export default HomeScreen;
