import { useRouter, useScrollToTop } from "expo-router";
import { Bookmark, Settings } from "lucide-react-native";
import { useRef } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TopoHeader } from "@/components/motion/TopoHeader";
import { withAlpha } from "@/theme/color";

import { PressScale } from "@/components/motion";
import { SecondaryButton } from "@/components/social/Buttons";
import { WeekHero } from "@/components/home/WeekHero";
import { SignInGate } from "@/components/social/SignInGate";
import { WeekCard } from "@/components/social/WeekCard";
import { TrophyShowcase } from "@/components/profile/Trophies";
import { ShareProfileButton } from "@/components/profile/ShareProfileButton";
import { useColors } from "@/hooks/useColors";
import { useMyProfile } from "@/hooks/useProfile";
import { useTabBarInset } from "@/hooks/useTabBarInset";
import { displayXL, tabletColumn } from "@/theme/tokens";

import { PersonPage } from "../friend/[id]";

/** You: your page as friends see it, your week, and the way into Settings. */
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const tabInset = useTabBarInset();
  const c = useColors();
  const router = useRouter();
  const { session, profile } = useMyProfile();
  const scroll = useRef<ScrollView>(null);
  // Tapping the Profile tab again scrolls back to the top.
  useScrollToTop(scroll);
  const { width } = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  return (
    <Animated.ScrollView
      ref={scroll}
      onScroll={onScroll}
      scrollEventThrottle={16}
      className="flex-1 bg-bg"
      contentContainerStyle={[
        tabletColumn,
        { paddingTop: insets.top + 12, paddingBottom: tabInset + 32 },
      ]}
    >
      <TopoHeader
        seed="profile"
        width={width}
        height={300}
        top={-(insets.top + 12)}
        scrollY={scrollY}
        color={withAlpha(c.climb, 0.28)}
      />
      <View className="flex-row items-center justify-between px-4">
        <Text maxFontSizeMultiplier={1.3} style={{ ...displayXL, color: c.fg }}>
          Profile
        </Text>
        {/* 44 pt targets in the corner the thumb reaches for "more": share, then Settings. */}
        <View style={{ flexDirection: "row", gap: 10 }}>
          {profile ? (
            <ShareProfileButton
              personId={profile.id}
              username={profile.username}
              name={profile.display_name}
              self
            />
          ) : null}
          <PressScale
            to={0.9}
            accessibilityRole="button"
            accessibilityLabel="Saved trails and maps"
            onPress={() => router.push("/saved")}
            hitSlop={4}
            style={{
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              backgroundColor: c.surface,
              width: 44,
              height: 44,
              borderWidth: 1,
              borderColor: c.raised,
            }}
          >
            <Bookmark size={19} strokeWidth={1.7} color={c.fg2} />
          </PressScale>
          <PressScale
            to={0.9}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/account")}
            hitSlop={8}
            style={{
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              backgroundColor: c.surface,
              width: 44,
              height: 44,
              borderWidth: 1,
              borderColor: c.raised,
            }}
          >
            <Settings size={20} strokeWidth={1.7} color={c.fg2} />
          </PressScale>
        </View>
      </View>
      {/* Signed out, your week still shows: it lives on this phone. */}
      {session && profile ? null : <WeekHero />}
      <SignInGate
        why="keep a profile your followers can see"
        title="Sign in to make your profile"
      >
        {(profile) => (
          <View>
            <View style={{ paddingHorizontal: 20 }}>
              {/* You first (photo, name, tag), then your week. */}
              <PersonPage
                id={profile.id}
                afterHeader={
                  <View style={{ marginTop: 8 }}>
                    <WeekHero />
                    <TrophyShowcase />
                    <WeekCard name={profile.display_name} />
                  </View>
                }
              />
              <View className="mt-6">
                <SecondaryButton
                  label="Edit profile"
                  onPress={() => router.push("/username")}
                />
              </View>
            </View>
          </View>
        )}
      </SignInGate>
    </Animated.ScrollView>
  );
}
