import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  BackHandler,
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  View,
  Modal,
  TouchableOpacity,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Image as ExpoImage } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Animated, ScrollView } from "react-native";
import { useTabScroll } from "../../../context/TabScrollContext";
import FeedbackModal from "../../../components/ui/FeedbackModal";
import { MaskedText } from "../../../components/ui/MaskedText";
import { getMacrosAPI } from "../../../services/clientApi";
import { getCachedLocation } from "../../../services/locationCache";
import { showToast } from "../../../utils/Toaster";
import DietSelection from "../../../components/ui/Diet/adddiet";

const { width } = Dimensions.get("window");

const Diet = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [gender, setGender] = useState("");
  const [activeTab, setActiveTab] = useState("ai");

  const [macrosData, setMacrosData] = useState(null);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [locationCoords, setLocationCoords] = useState(null);
  const [nutritionPurchased, setNutritionPurchased] = useState(false);
  const [dietPlanAssigned, setDietPlanAssigned] = useState(false);

  const scrollY = useTabScroll();

  useEffect(() => {
    if (params?.showTarget === "true") {
      setTimeout(() => setShowTargetModal(true), 500);
    } else if (params?.showFeedback === "true") {
      setTimeout(() => setShowFeedbackModal(true), 500);
    }
  }, [params?.showTarget, params?.showFeedback]);

  useFocusEffect(
    useCallback(() => {
      fetchMacros();
    }, []),
  );

  const fetchMacros = async () => {
    try {
      const res = await getMacrosAPI();
      if (res?.status === 200) {
        const overall = res.data.overall;
        const remaining = res.data.remaining;
        setNutritionPurchased(res?.nutrition_purchased ?? false);
        setDietPlanAssigned(res?.diet_plan_assigned ?? false);
        setMacrosData({
          caloriesTarget: overall.calories?.target ?? 0,
        });
      }
    } catch (error) {
      console.error("Error fetching macros:", error);
    }
  };

  useEffect(() => {
    const getGender = async () => {
      try {
        setGender(await AsyncStorage.getItem("gender"));
      } catch (err) {}
    };
    getGender();
    getCachedLocation().then((coords) => {
      if (coords) setLocationCoords(coords);
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      const backAction = () => {
        router.push("/client/home");
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        "hardwareBackPress",
        backAction,
      );
      return () => backHandler.remove();
    }, []),
  );

  const FeatureRow = ({ text }) => (
    <View style={styles.featureRow}>
      <Ionicons name="checkmark-circle" size={18} color="#28A745" />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );

  const renderAIPlanTab = () => (
    <View style={styles.cardWrapper}>
      {/* AI Diet Plan Card */}
      <View style={[styles.card, { backgroundColor: "#F5F5F7" }]}>
        <View style={styles.cardImageWrapper}>
          <ExpoImage
            source={require("../../../assets/images/nutrition/ai_diet.webp")}
            style={styles.cardImage}
            contentFit="cover"
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.priceRow}>
            <Text style={styles.priceSymbol}>₹</Text>
            <Text style={styles.priceAmount}>499</Text>
            <Text style={styles.pricePer}> / month</Text>
          </View>

          <FeatureRow text="AI-generated personalized diet plan" />
          <FeatureRow text="Diet Plan based on your Preferences" />
          <FeatureRow text="Log Food & Track Your Progress" />
          <FeatureRow text="Weekly Follow-ups based on progress" />

          <TouchableOpacity
            style={styles.aiButtonWrapper}
            onPress={() => router.push("/client/(dietcoach)/height")}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#739FD1", "#3A63D3"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButton}
            >
              <Text style={styles.startButtonText}>Start Instantly</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.viewPlanButtonWrapper}
            onPress={() => router.push("/client/(dietcoach)/savedmeal")}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#00BC7D", "#00BBA7"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButton}
            >
              <Text style={styles.startButtonText}>
                View Generated Diet Plan
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom info card */}
      <LinearGradient
        colors={["#EFF6FF", "#FAF5FF"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.infoCard}
      >
        <Text style={styles.infoTitle}>
          Human vs AI → Who should you choose?
        </Text>
        <Text style={styles.infoText}>
          Choose <Text style={{ fontWeight: "700" }}>AI</Text> for instant
          automated plans. Choose{" "}
          <Text style={{ fontWeight: "700" }}>Personal</Text> for dedicated
          human guidance.
        </Text>
      </LinearGradient>
    </View>
  );

  const renderPersonalCoachTab = () => (
    <View style={styles.cardWrapper}>
      {/* Basic Personal Card */}
      <View style={[styles.card, { backgroundColor: "#F8F8F6" }]}>
        <View style={styles.cardImageWrapper}>
          <ExpoImage
            source={require("../../../assets/images/nutrition/basic.webp")}
            style={styles.cardImage}
            contentFit="cover"
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.priceRow}>
            <Text style={styles.priceSymbol}>₹</Text>
            <Text style={styles.priceAmount}>199</Text>
          </View>

          <FeatureRow text="60 Minutes Video Consultation" />
          <FeatureRow text="Basic Diet Suggestions" />
          <FeatureRow text="Limited chat support" />
          <FeatureRow text="Beginner friendly" />

          <TouchableOpacity
            style={styles.personalButtonWrapper}
            onPress={() =>
              router.push({
                pathname: "/client/personalTemplate",
                params: { method: "personal" },
              })
            }
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#34CC6C", "#0C7633"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButton}
            >
              <Text style={styles.startButtonText}>Start Instantly</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      {/* Personal Nutritionist Card */}
      <View style={[styles.card, { backgroundColor: "#FEFEFF" }]}>
        <View style={styles.cardImageWrapper}>
          <ExpoImage
            source={require("../../../assets/images/nutrition/personal.webp")}
            style={styles.cardImage}
            contentFit="cover"
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.priceRow}>
            <Text style={styles.priceSymbol}>₹</Text>
            <Text style={styles.priceAmount}>1999</Text>
            <Text style={styles.pricePer}> / month</Text>
          </View>

          <FeatureRow text="Weekly Video Consultations" />
          <FeatureRow text="Personalized Diet Plan" />
          <FeatureRow text="Daily chat support" />
          <FeatureRow text="Progress tracking & adjustments" />

          <TouchableOpacity
            style={styles.personalNutriButtonWrapper}
            onPress={() => {
              if (dietPlanAssigned) {
                router.push("/client/(diet)/nutritionplan");
              } else if (nutritionPurchased) {
                // show not assigned modal handled in DietSelection
              } else {
                // show purchase modal handled in DietSelection
              }
            }}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#00BBA7", "#00BC7D"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButton}
            >
              <Text style={styles.startButtonText}>Get Personal Coach</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: "#FEFEFF" }]}>
        <View style={styles.cardImageWrapper}>
          <ExpoImage
            source={require("../../../assets/images/nutrition/personal.webp")}
            style={styles.cardImage}
            contentFit="cover"
          />
        </View>
        <View style={styles.cardBody}>
          <View style={styles.priceRow}>
            <Text style={styles.priceSymbol}>₹</Text>
            <Text style={styles.priceAmount}>5999</Text>
            <Text style={styles.pricePer}> / 3 months</Text>
          </View>

          <FeatureRow text="2 Dedicated Nutrition Coaches" />
          <FeatureRow text="Personalized Diet Plan" />
          <FeatureRow text="Weekly Consultations & Optimizations" />
          <FeatureRow text="Priority chat support" />
          <FeatureRow text="Log Food & Track Progress" />

          <TouchableOpacity
            style={styles.personalNutriButtonWrapper}
            onPress={() => {
              if (dietPlanAssigned) {
                router.push("/client/(diet)/nutritionplan");
              } else if (nutritionPurchased) {
                // show not assigned modal handled in DietSelection
              } else {
                // show purchase modal handled in DietSelection
              }
            }}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={["#00BBA7", "#00BC7D"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButton}
            >
              <Text style={styles.startButtonText}>Get Personal Coach</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom + 10 }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <Text style={styles.headerTitle}>Choose Your Nutrition Plan</Text>
      </View>
      <Text style={styles.subtitle}>
        Personalized diets designed for your fitness goals
      </Text>

      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "ai" && styles.tabActive]}
          onPress={() => setActiveTab("ai")}
          activeOpacity={0.7}
        >
          <Ionicons
            name="sparkles"
            size={16}
            color={activeTab === "ai" ? "#3A63D3" : "#888"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[styles.tabText, activeTab === "ai" && styles.tabTextActive]}
          >
            AI Diet Coach
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === "personal" && styles.tabActive]}
          onPress={() => setActiveTab("personal")}
          activeOpacity={0.7}
        >
          <Ionicons
            name="people"
            size={16}
            color={activeTab === "personal" ? "#3A63D3" : "#888"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.tabText,
              activeTab === "personal" && styles.tabTextActive,
            ]}
          >
            Personal Coach
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 60, paddingHorizontal: 16 }}
        onScroll={
          scrollY
            ? Animated.event(
                [{ nativeEvent: { contentOffset: { y: scrollY } } }],
                { useNativeDriver: false },
              )
            : undefined
        }
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        {activeTab === "ai" ? renderAIPlanTab() : renderPersonalCoachTab()}
      </ScrollView>

      {/* Modals from DietSelection (payment, guest, etc.) */}
      <DietSelection
        gender={gender}
        locationCoords={locationCoords}
        nutritionPurchased={nutritionPurchased}
        dietPlanAssigned={dietPlanAssigned}
        hidden
      />

      {/* Target Achievement Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showTargetModal}
        onRequestClose={() => setShowTargetModal(false)}
      >
        <View style={styles.achievementOverlay}>
          <View style={styles.achievementContent}>
            <TouchableOpacity
              style={styles.achievementClose}
              onPress={() => setShowTargetModal(false)}
            >
              <Ionicons name="close" size={24} color="#666" />
            </TouchableOpacity>

            <ExpoImage
              source={require("../../../assets/images/modal/diet.webp")}
              style={styles.achievementImage}
              contentFit="cover"
            />

            <View style={{ marginBottom: 8 }}>
              <MaskedText
                bg1="#28A745"
                bg2="#007BFF"
                text="Great job!"
                textStyle={styles.achievementTitleText}
              >
                Great job!
              </MaskedText>
            </View>

            <View style={{ marginBottom: 8 }}>
              <MaskedText
                bg1="#28A745"
                bg2="#007BFF"
                text="You've hit your daily diet goal!"
                textStyle={styles.achievementSubtitleText}
              >
                You've hit your daily diet goal!
              </MaskedText>
            </View>

            <View style={styles.achievementTextRow}>
              <Text style={styles.achievementText}>You've consumed </Text>
              <MaskedText
                bg1="#28A745"
                bg2="#007BFF"
                text={`${Math.round(macrosData?.caloriesTarget ?? 0)}`}
                textStyle={styles.achievementAmount}
              >
                {Math.round(macrosData?.caloriesTarget ?? 0)}
              </MaskedText>
              <Text style={styles.achievementText}>kcal today</Text>
            </View>

            <Text style={styles.achievementSubtext}>
              Stay consistent — your body's loving the progress
            </Text>
          </View>
        </View>
      </Modal>

      {/* Feedback Modal */}
      <FeedbackModal
        visible={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#000000",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    color: "#666",
    textAlign: "center",
    marginBottom: 14,
  },
  // ── Tab Switcher ──
  tabContainer: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: "#F2F2F2",
    borderRadius: 12,
    padding: 6,
    marginBottom: 10,
    paddingVertical: 8,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#888",
  },
  tabTextActive: {
    color: "#1A1A1A",
  },
  chooseLabel: {
    fontSize: 12,
    color: "#999",
    textAlign: "center",
    marginBottom: 8,
  },
  // ── Cards ──
  cardWrapper: {
    gap: 16,
  },
  card: {
    borderRadius: 18,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  cardImageWrapper: {
    width: "100%",
    height: 120,
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  cardBody: {
    padding: 18,
    paddingTop: 6,
  },
  // ── Pricing ──
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: 8,
  },
  priceSymbol: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A1A1A",
  },
  priceAmount: {
    fontSize: 32,
    fontWeight: "800",
    color: "#1A1A1A",
  },
  pricePer: {
    fontSize: 14,
    color: "#888",
    fontWeight: "500",
  },
  // ── Features ──
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  featureText: {
    fontSize: 13,
    color: "#444",
    fontWeight: "500",
    flex: 1,
  },
  // ── Buttons ──
  aiButtonWrapper: {
    marginTop: 14,
    borderRadius: 8,
    overflow: "hidden",
  },
  viewPlanButtonWrapper: {
    marginTop: 10,
    borderRadius: 8,
    overflow: "hidden",
  },
  personalButtonWrapper: {
    marginTop: 14,
    borderRadius: 8,
    overflow: "hidden",
  },
  personalNutriButtonWrapper: {
    marginTop: 14,
    borderRadius: 8,
    overflow: "hidden",
  },
  startButton: {
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 8,
  },
  startButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  // ── Info Card ──
  infoCard: {
    borderRadius: 16,
    padding: 18,
    alignItems: "center",
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 6,
    textAlign: "center",
  },
  infoText: {
    fontSize: 12,
    color: "#666",
    textAlign: "center",
    lineHeight: 18,
  },
  // ── Achievement Modal ──
  achievementOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  achievementContent: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 30,
    width: "90%",
    maxWidth: 400,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  achievementClose: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 10,
  },
  achievementImage: {
    width: 180,
    height: 160,
    marginBottom: 20,
  },
  achievementTitleText: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  achievementSubtitleText: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  achievementTextRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    gap: 3,
  },
  achievementText: {
    fontSize: 12,
    color: "#333",
    textAlign: "center",
  },
  achievementAmount: {
    fontSize: 16,
    fontWeight: "700",
  },
  achievementSubtext: {
    fontSize: 10,
    color: "#868686",
    marginTop: 5,
    marginBottom: 25,
    textAlign: "center",
  },
});

export default Diet;
