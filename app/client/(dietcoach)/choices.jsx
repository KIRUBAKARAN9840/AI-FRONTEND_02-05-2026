import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  BackHandler,
  Dimensions,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaskedText } from "../../../components/ui/MaskedText";

const ACCENT = "#00BC7D";
const GRADIENT_1 = "#00BC7D";
const GRADIENT_2 = "#00BBA7";

const { width } = Dimensions.get("window");
const GRID_GAP = 10;
const CARD_SIZE = (width - 40 - GRID_GAP * 2) / 3;

const FOOD_OPTIONS = {
  Vegan: [
    {
      id: "v1",
      label: "Avocado Toast",
      image:
        "https://images.unsplash.com/photo-1541519227354-08fa5d50c44d?w=200&h=200&fit=crop",
    },
    {
      id: "v2",
      label: "Quinoa Bowl",
      image:
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&h=200&fit=crop",
    },
    {
      id: "v3",
      label: "Smoothie Bowl",
      image:
        "https://images.unsplash.com/photo-1590301157890-4810ed352733?w=200&h=200&fit=crop",
    },
    {
      id: "v4",
      label: "Tofu Stir Fry",
      image:
        "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=200&h=200&fit=crop",
    },
    {
      id: "v5",
      label: "Lentil Soup",
      image:
        "https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop",
    },
    {
      id: "v6",
      label: "Falafel Wrap",
      image:
        "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=200&h=200&fit=crop",
    },
    {
      id: "v7",
      label: "Veggie Burger",
      image:
        "https://images.unsplash.com/photo-1520072959219-c595e6cdc07a?w=200&h=200&fit=crop",
    },
    {
      id: "v8",
      label: "Chickpea Salad",
      image:
        "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop",
    },
    {
      id: "v9",
      label: "Mushroom Pasta",
      image:
        "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=200&h=200&fit=crop",
    },
    {
      id: "v10",
      label: "Fruit Salad",
      image:
        "https://images.unsplash.com/photo-1564093497595-593b96d80571?w=200&h=200&fit=crop",
    },
  ],
  Vegetarian: [
    {
      id: "vg1",
      label: "Paneer Tikka",
      image:
        "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=200&h=200&fit=crop",
    },
    {
      id: "vg2",
      label: "Caprese Salad",
      image:
        "https://images.unsplash.com/photo-1608032077018-c9aad9565d29?w=200&h=200&fit=crop",
    },
    {
      id: "vg3",
      label: "Veggie Pizza",
      image:
        "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=200&h=200&fit=crop",
    },
    {
      id: "vg4",
      label: "Mac & Cheese",
      image:
        "https://images.unsplash.com/photo-1543339494-b4cd4f7ba686?w=200&h=200&fit=crop",
    },
    {
      id: "vg5",
      label: "Greek Salad",
      image:
        "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=200&h=200&fit=crop",
    },
    {
      id: "vg6",
      label: "Cheese Omelette",
      image:
        "https://images.unsplash.com/photo-1525351484163-7529414344d8?w=200&h=200&fit=crop",
    },
    {
      id: "vg7",
      label: "Spinach Wrap",
      image:
        "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&h=200&fit=crop",
    },
    {
      id: "vg8",
      label: "Pasta Alfredo",
      image:
        "https://images.unsplash.com/photo-1645112411341-6c4fd023714a?w=200&h=200&fit=crop",
    },
    {
      id: "vg9",
      label: "Palak Paneer",
      image:
        "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=200&h=200&fit=crop",
    },
    {
      id: "vg10",
      label: "Veggie Soup",
      image:
        "https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop",
    },
  ],
  Eggetarian: [
    {
      id: "eg1",
      label: "Egg Fried Rice",
      image:
        "https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=200&h=200&fit=crop",
    },
    {
      id: "eg2",
      label: "Scrambled Eggs",
      image:
        "https://images.unsplash.com/photo-1525351484163-7529414344d8?w=200&h=200&fit=crop",
    },
    {
      id: "eg3",
      label: "Egg Sandwich",
      image:
        "https://images.unsplash.com/photo-1528735602780-2552fd46c7af?w=200&h=200&fit=crop",
    },
    {
      id: "eg4",
      label: "French Toast",
      image:
        "https://images.unsplash.com/photo-1484723091739-30a097e8f929?w=200&h=200&fit=crop",
    },
    {
      id: "eg5",
      label: "Egg Curry",
      image:
        "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=200&h=200&fit=crop",
    },
    {
      id: "eg6",
      label: "Omelette",
      image:
        "https://images.unsplash.com/photo-1510693206972-df098062cb71?w=200&h=200&fit=crop",
    },
    {
      id: "eg7",
      label: "Egg Salad",
      image:
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&h=200&fit=crop",
    },
    {
      id: "eg8",
      label: "Shakshuka",
      image:
        "https://images.unsplash.com/photo-1590412200988-a436970781fa?w=200&h=200&fit=crop",
    },
    {
      id: "eg9",
      label: "Egg Wrap",
      image:
        "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&h=200&fit=crop",
    },
    {
      id: "eg10",
      label: "Pancakes",
      image:
        "https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=200&h=200&fit=crop",
    },
  ],
  "Non-vegetarian": [
    {
      id: "nv1",
      label: "Grilled Chicken",
      image:
        "https://images.unsplash.com/photo-1532550907401-a500c9a57435?w=200&h=200&fit=crop",
    },
    {
      id: "nv2",
      label: "Salmon Fillet",
      image:
        "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=200&h=200&fit=crop",
    },
    {
      id: "nv3",
      label: "Steak",
      image:
        "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=200&h=200&fit=crop",
    },
    {
      id: "nv4",
      label: "Chicken Biryani",
      image:
        "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=200&h=200&fit=crop",
    },
    {
      id: "nv5",
      label: "Fish Tacos",
      image:
        "https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?w=200&h=200&fit=crop",
    },
    {
      id: "nv6",
      label: "Turkey Wrap",
      image:
        "https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=200&h=200&fit=crop",
    },
    {
      id: "nv7",
      label: "Lamb Chops",
      image:
        "https://images.unsplash.com/photo-1514516345957-556ca7d90a29?w=200&h=200&fit=crop",
    },
    {
      id: "nv8",
      label: "Shrimp Pasta",
      image:
        "https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=200&h=200&fit=crop",
    },
    {
      id: "nv9",
      label: "Chicken Soup",
      image:
        "https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop",
    },
    {
      id: "nv10",
      label: "Sushi",
      image:
        "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=200&h=200&fit=crop",
    },
  ],
  Keto: [
    {
      id: "k1",
      label: "Bacon & Eggs",
      image:
        "https://images.unsplash.com/photo-1525351484163-7529414344d8?w=200&h=200&fit=crop",
    },
    {
      id: "k2",
      label: "Avocado Salad",
      image:
        "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=200&h=200&fit=crop",
    },
    {
      id: "k3",
      label: "Butter Chicken",
      image:
        "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=200&h=200&fit=crop",
    },
    {
      id: "k4",
      label: "Cheese Platter",
      image:
        "https://images.unsplash.com/photo-1452195100486-9cc805987862?w=200&h=200&fit=crop",
    },
    {
      id: "k5",
      label: "Grilled Salmon",
      image:
        "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=200&h=200&fit=crop",
    },
    {
      id: "k6",
      label: "Cauliflower Rice",
      image:
        "https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?w=200&h=200&fit=crop",
    },
    {
      id: "k7",
      label: "Zucchini Noodles",
      image:
        "https://images.unsplash.com/photo-1556761223-4c4282c73f77?w=200&h=200&fit=crop",
    },
    {
      id: "k8",
      label: "Steak Salad",
      image:
        "https://images.unsplash.com/photo-1600891964092-4316c288032e?w=200&h=200&fit=crop",
    },
    {
      id: "k9",
      label: "Almond Butter",
      image:
        "https://images.unsplash.com/photo-1612187209234-2c2f18801cad?w=200&h=200&fit=crop",
    },
    {
      id: "k10",
      label: "Egg Muffins",
      image:
        "https://images.unsplash.com/photo-1510693206972-df098062cb71?w=200&h=200&fit=crop",
    },
  ],
  Paleo: [
    {
      id: "p1",
      label: "Grilled Meat",
      image:
        "https://images.unsplash.com/photo-1558030006-450675393462?w=200&h=200&fit=crop",
    },
    {
      id: "p2",
      label: "Sweet Potato",
      image:
        "https://images.unsplash.com/photo-1596097635121-14b63a7a4c19?w=200&h=200&fit=crop",
    },
    {
      id: "p3",
      label: "Berry Bowl",
      image:
        "https://images.unsplash.com/photo-1590301157890-4810ed352733?w=200&h=200&fit=crop",
    },
    {
      id: "p4",
      label: "Grilled Fish",
      image:
        "https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=200&h=200&fit=crop",
    },
    {
      id: "p5",
      label: "Chicken Wings",
      image:
        "https://images.unsplash.com/photo-1527477396000-e27163b4bab1?w=200&h=200&fit=crop",
    },
    {
      id: "p6",
      label: "Mixed Nuts",
      image:
        "https://images.unsplash.com/photo-1536591375611-58d8652252c1?w=200&h=200&fit=crop",
    },
    {
      id: "p7",
      label: "Veggie Stir Fry",
      image:
        "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=200&h=200&fit=crop",
    },
    {
      id: "p8",
      label: "Bone Broth",
      image:
        "https://images.unsplash.com/photo-1547592166-23ac45744acd?w=200&h=200&fit=crop",
    },
    {
      id: "p9",
      label: "Fruit Plate",
      image:
        "https://images.unsplash.com/photo-1564093497595-593b96d80571?w=200&h=200&fit=crop",
    },
    {
      id: "p10",
      label: "Egg & Avocado",
      image:
        "https://images.unsplash.com/photo-1541519227354-08fa5d50c44d?w=200&h=200&fit=crop",
    },
  ],
};

const Choices = () => {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [selected, setSelected] = useState([]);

  const preference = params.preference || "Non-vegetarian";
  const foods = FOOD_OPTIONS[preference] || FOOD_OPTIONS["Non-vegetarian"];

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        router.back();
        return true;
      };
      const backHandler = BackHandler.addEventListener(
        "hardwareBackPress",
        onBackPress,
      );
      return () => backHandler.remove();
    }, [router]),
  );

  const toggleFood = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id],
    );
  };

  const getLabel = (id) => {
    const item = foods.find((f) => f.id === id);
    return item ? item.label : id;
  };

  const handleContinue = () => {
    const labels = selected.map((id) => getLabel(id));
    router.push({
      pathname: "/client/(dietcoach)/medical",
      params: {
        ...params,
        choices: labels.join(","),
      },
    });
  };

  const canContinue = true;

  return (
    <LinearGradient
      colors={["#ECFDF5", "#FFFFFF", "#F0FDFA"]}
      locations={[0, 0.5, 1]}
      start={[0, 0]}
      end={[1, 1]}
      style={[styles.root, { paddingTop: insets.top }]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Feather name="arrow-left" size={24} color={ACCENT} />
        </TouchableOpacity>
        <View style={styles.stepIndicator}>
          <Text style={styles.stepText}>Step 7 of 8</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.titleContainer}>
        <Text style={styles.titleText}>Select your </Text>
        <MaskedText
          bg1={GRADIENT_1}
          bg2={GRADIENT_2}
          text="preferences"
          textStyle={styles.titleTextBold}
        />
      </View>
      <Text style={styles.subtitleText}>Select your preferred dishes</Text>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.grid}>
          {foods.map((item) => {
            const isActive = selected.includes(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.card, isActive && styles.cardActive]}
                onPress={() => toggleFood(item.id)}
                activeOpacity={0.7}
              >
                {isActive && (
                  <View style={styles.cardCheck}>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={ACCENT}
                    />
                  </View>
                )}
                <Image
                  source={{ uri: item.image }}
                  style={styles.cardImage}
                  resizeMode="cover"
                />
                <Text
                  style={[styles.cardLabel, isActive && styles.cardLabelActive]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Selected chips */}
        {selected.length > 0 && (
          <View style={styles.chipsSection}>
            <Text style={styles.chipsLabel}>
              Selected: {selected.length}
            </Text>
            <View style={styles.chipsRow}>
              {selected.map((id) => (
                <View key={id} style={styles.chipWrapper}>
                  <LinearGradient
                    colors={[GRADIENT_1, GRADIENT_2]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.chip}
                  >
                    <View style={styles.chipDot} />
                    <Text style={styles.chipText}>{getLabel(id)}</Text>
                    <TouchableOpacity
                      onPress={() => toggleFood(id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="x" size={14} color="#fff" />
                    </TouchableOpacity>
                  </LinearGradient>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <View
        style={[styles.bottomContainer, { paddingBottom: insets.bottom + 20 }]}
      >
        <TouchableOpacity
          style={styles.continueButtonWrapper}
          onPress={handleContinue}
          activeOpacity={0.85}
          disabled={!canContinue}
        >
          <LinearGradient
            colors={
              canContinue ? [GRADIENT_1, GRADIENT_2] : ["#EEEEEE", "#EEEEEE"]
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.continueButton}
          >
            <Text
              style={[
                styles.continueButtonText,
                !canContinue && styles.disabledButtonText,
              ]}
            >
              Continue
            </Text>
            <Feather
              name="arrow-right"
              size={16}
              color={canContinue ? "white" : "#454545"}
            />
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
};

export default Choices;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  backButton: {
    padding: 5,
  },
  stepIndicator: {
    flex: 1,
    alignItems: "center",
  },
  stepText: {
    fontSize: 14,
    color: "#6A7282",
    fontWeight: "500",
  },
  headerSpacer: {
    width: 34,
  },
  titleContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    marginTop: 0,
    flexWrap: "wrap",
  },
  titleText: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1A1A1A",
  },
  titleTextBold: {
    fontSize: 24,
    fontWeight: "700",
  },
  subtitleText: {
    fontSize: 13,
    color: "#999",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 15,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GRID_GAP,
    justifyContent: "flex-start",
  },
  card: {
    width: CARD_SIZE,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#eee",
    position: "relative",
    overflow: "hidden",
    paddingBottom: 10,
  },
  cardActive: {
    borderColor: ACCENT,
    backgroundColor: "#FFFFFF",
  },
  cardImage: {
    width: CARD_SIZE - 4,
    height: CARD_SIZE - 20,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    marginBottom: 8,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#666",
    textAlign: "center",
    paddingHorizontal: 4,
  },
  cardLabelActive: {
    color: "#333",
  },
  cardCheck: {
    position: "absolute",
    top: 6,
    right: 6,
    zIndex: 2,
    backgroundColor: "#fff",
    borderRadius: 9,
  },
  // Chips
  chipsSection: {
    marginTop: 20,
  },
  chipsLabel: {
    fontSize: 12,
    color: "#999",
    marginBottom: 8,
  },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chipWrapper: {
    borderRadius: 20,
    overflow: "hidden",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    gap: 6,
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#fff",
  },
  // Bottom
  bottomContainer: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  continueButtonWrapper: {
    borderRadius: 12,
    overflow: "hidden",
    width: "75%",
    alignSelf: "center",
  },
  continueButton: {
    flexDirection: "row",
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    gap: 6,
  },
  continueButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  disabledButtonText: {
    color: "#454545",
  },
});
