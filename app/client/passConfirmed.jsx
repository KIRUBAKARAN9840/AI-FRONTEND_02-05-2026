import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  BackHandler,
  Modal,
} from "react-native";
import React, { useEffect, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { MaskedText } from "../../components/ui/MaskedText";

const PassConfirmed = () => {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [isMounted, setIsMounted] = useState(true);

  useEffect(() => {
    setIsMounted(true);
    const backHandler = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        router.replace("/client/(tabs)/home");
        return true;
      },
    );

    return () => {
      backHandler.remove();
      setIsMounted(false);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (isMounted) {
        setShowReferralModal(true);
      }
    }, 2500);

    return () => {
      clearTimeout(timer);
      setShowReferralModal(false);
    };
  }, [isMounted]);

  const gymName = params.gymName || "Gym";
  const numberOfDays = parseInt(params.days) || 1;
  const startDateStr = params.startDate;
  const groupCount = parseInt(params.groupCount) || 0;

  // Parse dates from YYYY-MM-DD format
  const parseDateFromStr = (dateStr) => {
    if (!dateStr) return null;
    const [year, month, day] = dateStr.split("-");
    return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
  };

  // Use exact selected dates if provided
  const selectedDates = (() => {
    if (params.selectedDates) {
      try {
        return JSON.parse(params.selectedDates)
          .map(parseDateFromStr)
          .filter(Boolean);
      } catch {
        // fall through
      }
    }
    const startDate = parseDateFromStr(startDateStr);
    return startDate ? [startDate] : [];
  })();

  const formatDate = (date) => {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const day = days[date.getDay()];
    const month = months[date.getMonth()];
    const dateNum = date.getDate();
    return `${day}, ${month} ${dateNum}`;
  };

  const formatDateShort = (date) => {
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const month = months[date.getMonth()];
    const dateNum = date.getDate();
    return `${month} ${dateNum}`;
  };

  const getPassTitle = () => {
    if (numberOfDays === 1) return "1 Day Pass Booked";
    if (numberOfDays === 5) return "5 Day Pass Booked";
    return `${numberOfDays} Day Pass Booked`;
  };

  const handleViewAllPasses = () => {
    router.push({
      pathname: "/client/allpass",
      params: {
        tab: "passes",
      },
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Referral Modal */}
      <Modal
        visible={showReferralModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowReferralModal(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setShowReferralModal(false)}
          >
            <MaterialIcons name="close" size={28} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.modalContent}>
            {/* Card */}
            <View style={styles.rewardCard}>
              <Text style={styles.congratsText}>Congratulations!!!</Text>
              <Image
                source={require("../../assets/images/refer/coin.webp")}
                style={styles.coinImage}
                contentFit="contain"
              />
              <Text style={styles.rewardTitle}>You've earned Reward Entry</Text>
              <Text style={styles.rewardSubtitle}>
                Collect more entries and get a chance to win an
              </Text>
              <Text style={styles.rewardPrize}>iPhone 17 Pro Max!</Text>
              <TouchableOpacity
                style={styles.viewEntriesButton}
                onPress={() => {
                  setShowReferralModal(false);
                  router.push("/client/rewardprogram");
                }}
              >
                <Text style={styles.viewEntriesText}>View Entries</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Success Icon */}
        <View style={styles.iconContainer}>
          <Image
            source={require("../../assets/images/sessions/tick.png")}
            style={styles.tickIcon}
            contentFit="contain"
          />
        </View>

        {/* Success Message */}
        <Text style={styles.successTitle}>Booking Confirmed !</Text>
        <Text style={styles.successSubtitle}>
          Your fitness journey starts now 🎉
        </Text>

        {/* Pass Details Card */}
        <View style={styles.passCard}>
          <LinearGradient
            colors={["rgba(91, 43, 155, 0.15)", "rgba(255, 60, 123, 0.15)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradientCard}
          >
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleRow}>
                <Image
                  source={require("../../assets/images/plans/crown.png")}
                  style={styles.crownIcon}
                />
                <MaskedText
                  bg1="#5B2B9B"
                  bg2="#FF3C7B"
                  text={getPassTitle()}
                  textStyle={styles.cardHeaderText}
                />
              </View>
              <View style={styles.activeBadge}>
                <MaterialIcons name="check-circle" size={14} color="#FFFFFF" />
                <Text style={styles.activeText}>ACTIVE</Text>
              </View>
            </View>

            <View style={styles.cardBody}>
              <View style={styles.gymInfoRow}>
                <MaterialIcons name="location-on" size={16} color="#666" />
                <Text style={styles.gymName}>{gymName}</Text>
              </View>

              <View style={styles.datesContainer}>
                {selectedDates.map((date, index) => (
                  <Text key={index} style={styles.dateLabel}>
                    {formatDateShort(date)}
                    {index < selectedDates.length - 1 ? ", " : ""}
                  </Text>
                ))}
              </View>

              <View style={styles.warningContainer}>
                <MaterialIcons name="info-outline" size={16} color="#666" />
                <Text style={styles.warningText}>
                  This pass cannot be canceled once activated.
                </Text>
              </View>

              {groupCount > 0 && (
                <View style={styles.friendsBanner}>
                  <MaterialIcons name="group" size={16} color="#5B2B9B" />
                  <MaskedText
                    bg1="#5B2B9B"
                    bg2="#FF3C7B"
                    text={`You can take ${groupCount} friend${groupCount > 1 ? "s" : ""} with you using this pass`}
                    textStyle={styles.friendsBannerText}
                  />
                </View>
              )}
            </View>
          </LinearGradient>
        </View>

        {/* Schedule Card */}
        <View style={styles.scheduleSection}>
          <View style={styles.scheduleSectionHeader}>
            <MaterialIcons name="event" size={20} color="#FF5757" />
            <Text style={styles.scheduleSectionTitle}>Your Schedule</Text>
          </View>

          {selectedDates.map((date, index) => (
            <View key={index} style={styles.scheduleCard}>
              <Text style={styles.scheduleDate}>{formatDate(date)}</Text>
              <MaterialIcons name="check-circle" size={20} color="#00C853" />
            </View>
          ))}
        </View>

        {/* Gym Entry Rules */}
        <View style={styles.rulesSection}>
          <View style={styles.rulesSectionHeader}>
            <MaterialIcons name="work" size={20} color="#FF5757" />
            <Text style={styles.rulesSectionTitle}>Gym Entry Rules</Text>
          </View>
          <View style={styles.rulesCard}>
            <Text style={styles.ruleItem}>
              • Entry allowed only on booked date(s).
            </Text>
            <Text style={styles.ruleItem}>
              • For Check-in to Fitness Studio, either Scan the QR of the gym
              using the pass scanner (Self Check In) or Show the pass QR to the
              gym admin for scanning.
            </Text>
            <Text style={styles.ruleItem}>
              • One booking = one entry (non-transferable)
            </Text>
            <Text style={styles.ruleItem}>
              • No refunds for missed or unused sessions
            </Text>
            <Text style={styles.ruleItem}>
              • Gym equipment usage is subject to availability
            </Text>
            <Text style={styles.ruleItem}>
              • Any damage to equipment may be chargeable
            </Text>
            <Text style={styles.ruleItem}>
              • For Any Support Related to Daily Pass Scanning / Fitness Studio
              Availability, Reach out to Fitness Studio Contact Number Mentioned
              in the Pass
            </Text>
            <Text style={styles.ruleItem}>
              • Management reserves the right to deny entry in case of rule
              violation
            </Text>
          </View>
        </View>

        {/* Terms & Conditions */}
        <View style={styles.rulesSection}>
          <View style={styles.rulesSectionHeader}>
            <MaterialIcons name="description" size={20} color="#FF5757" />
            <Text style={styles.rulesSectionTitle}>Terms & Conditions</Text>
          </View>
          <View style={styles.rulesCard}>
            <Text style={styles.ruleItem}>
              • Refund will only be initiated if the Fitness Studio is closed
              during its mentioned operating hours, after verifying with the
              Fitness Studio Owner.
            </Text>
            <Text style={styles.ruleItem}>
              • The pass cannot be rescheduled once booked.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* View All Passes Button */}
      <View
        style={[styles.buttonContainer, { paddingBottom: insets.bottom + 20 }]}
      >
        <TouchableOpacity
          style={styles.viewButton}
          onPress={handleViewAllPasses}
        >
          <LinearGradient
            colors={["#00C950", "#009966"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.viewGradient}
          >
            <Text style={styles.viewButtonText}>View Booked Passes</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default PassConfirmed;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 120,
  },
  iconContainer: {
    alignItems: "center",
    marginBottom: 20,
  },
  tickIcon: {
    width: 100,
    height: 100,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1A1A1A",
    textAlign: "center",
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginBottom: 30,
  },
  passCard: {
    marginBottom: 24,
    borderRadius: 16,
    overflow: "hidden",
  },
  gradientCard: {
    padding: 20,
    paddingHorizontal: 0,
    borderRadius: 16,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    borderBottomWidth: 2,
    paddingBottom: 14,
    borderBottomColor: "#ffffff",
    paddingHorizontal: 16,
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  crownIcon: {
    width: 20,
    height: 20,
  },
  cardHeaderText: {
    fontSize: 16,
    fontWeight: "700",
  },
  activeBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#01BE2C",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  activeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "600",
  },
  cardBody: {
    gap: 16,
    paddingHorizontal: 16,
  },
  gymInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  gymName: {
    fontSize: 14,
    color: "#333",
    fontWeight: "600",
  },
  datesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dateLabel: {
    fontSize: 13,
    color: "#333",
    fontWeight: "500",
  },
  warningContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(91, 43, 155, 0.08)",
    padding: 12,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 11,
    color: "#666",
    lineHeight: 18,
  },
  friendsBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(91, 43, 155, 0.1)",
    padding: 10,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(91, 43, 155, 0.2)",
  },
  friendsBannerText: {
    flex: 1,
    fontSize: 12,
    color: "#5B2B9B",
    fontWeight: "600",
    lineHeight: 18,
  },
  rulesSection: {
    marginBottom: 24,
  },
  rulesSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  rulesSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  rulesCard: {
    backgroundColor: "#FFF",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E5E5",
    gap: 12,
  },
  ruleItem: {
    fontSize: 13,
    color: "#666",
    lineHeight: 20,
  },
  scheduleSection: {
    marginBottom: 20,
  },
  scheduleSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  scheduleSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#666",
  },
  scheduleCard: {
    backgroundColor: "#F8F9FA",
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  scheduleDate: {
    fontSize: 14,
    color: "#333",
    fontWeight: "500",
  },
  buttonContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E5E5",
  },
  viewButton: {
    borderRadius: 12,
    overflow: "hidden",
  },
  viewGradient: {
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  viewButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "82%",
    alignItems: "center",
  },
  closeButton: {
    position: "absolute",
    top: 40,
    right: 20,
    zIndex: 10,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    borderRadius: 20,
    padding: 6,
  },
  coinImage: {
    width: 110,
    height: 110,
    marginVertical: 16,
  },
  rewardCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingTop: 28,
    paddingBottom: 28,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  congratsText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 16,
  },
  rewardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#E6A817",
    marginBottom: 10,
    textAlign: "center",
  },
  rewardSubtitle: {
    fontSize: 13,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
  },
  rewardPrize: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1A1A",
    marginBottom: 24,
  },
  viewEntriesButton: {
    width: "100%",
    backgroundColor: "#E6A817",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  viewEntriesText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
