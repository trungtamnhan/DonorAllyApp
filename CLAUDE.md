# DonorAllyApp - Claude Code Instructions

## Project Overview
DonorAlly Mobile Companion App - A React Native/Expo mobile app that serves as a field companion for the DonorAlly web CRM.

## Required Skills
- **expo-expert**: Always use for Expo/React Native development guidance

## Tech Stack
- **Framework**: Expo SDK 53 with Expo Router
- **Language**: TypeScript
- **Backend**: Supabase (shared with web app)
- **State**: Zustand
- **Styling**: React Native StyleSheet

## Key Commands
- `npx expo start --tunnel` - Start dev server with tunnel for phone testing
- `npx expo start --clear` - Clear cache and restart
- `eas build --platform ios` - Build for iOS
- `eas build --platform android` - Build for Android

## Project Structure
```
app/              # Expo Router pages
├── (auth)/       # Auth screens
├── (tabs)/       # Main tab navigator
components/       # Reusable components
lib/              # Utilities, Supabase client
stores/           # Zustand stores
types/            # TypeScript types
```

## Related Projects
- Web App: `/Users/bailey/dev/DonorAlly` (Next.js)
- Both share the same Supabase backend

## Environment Variables
Required in `.env`:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_API_URL`
