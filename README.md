# DonorAlly Mobile Companion App

A React Native/Expo mobile app that serves as a field companion for the [DonorAlly](https://github.com/Realmullens/DonorAlly) web CRM. Built for fundraisers and donor relations professionals who need mobile access to their supporter data while on the go.

## Relationship with DonorAlly Web App

This mobile app is designed to work **alongside** the main DonorAlly web application, not replace it. Here's how they fit together:

### Shared Resources
| Resource | Description |
|----------|-------------|
| **Supabase Backend** | Both apps connect to the same Supabase project, sharing the same database, authentication, and real-time subscriptions |
| **User Accounts** | Users log in with the same credentials on both platforms |
| **Data** | People, tasks, messages, donations, and AI conversations sync in real-time between web and mobile |
| **API Endpoints** | Mobile app calls the web app's API routes for AI chat, SMS sending, and other server-side operations |

### What's Different
| Aspect | Web App | Mobile App |
|--------|---------|------------|
| **Framework** | Next.js 14 (React) | Expo SDK 53 (React Native) |
| **Primary Use** | Full CRM management, reporting, admin | Field work, quick lookups, messaging |
| **Features** | Complete feature set | Focused subset for mobile use |
| **Pipeline View** | Full drag-and-drop pipeline | Hidden (desktop-optimized) |
| **Styling** | Tailwind CSS | React Native StyleSheet |

### Architecture Diagram
```
┌─────────────────────────────────────────────────────────────┐
│                        Supabase                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│  │ Database │  │   Auth   │  │ Storage  │  │ Realtime │    │
│  └────▲─────┘  └────▲─────┘  └────▲─────┘  └────▲─────┘    │
└───────┼─────────────┼─────────────┼─────────────┼──────────┘
        │             │             │             │
        └──────────┬──┴─────────────┴──┬──────────┘
                   │                   │
         ┌─────────▼─────────┐ ┌───────▼────────┐
         │  DonorAlly Web    │ │ DonorAlly Mobile│
         │  (Next.js)        │ │ (Expo)          │
         │                   │ │                 │
         │ • Full CRM        │ │ • Field access  │
         │ • Pipeline view   │ │ • Quick lookups │
         │ • Reporting       │ │ • SMS messaging │
         │ • Admin tools     │ │ • AI assistant  │
         │ • API routes ◄────┼─┤ • Contact sync  │
         └───────────────────┘ └─────────────────┘
```

## Features

### Support Dashboard
- Monthly/yearly support goal tracking with visual progress
- Activity feed showing recent donations and interactions
- Thank you queue for pending acknowledgments
- Quick stats on supporter counts and giving trends

### People Management
- List and map views of all contacts
- Filter by prospects vs. supporters
- Sort by name, status, distance, or last contact
- Full contact profiles with interaction history
- Add/edit contacts with address geocoding

### AI Assistant
- Natural language queries about your data
- Conversation history synced with web app
- Text-to-speech for hands-free use
- Voice input for dictation
- Quick action suggestions

### Tasks
- Today, Scheduled, All, Completed, Overdue filters
- Task types: Follow-ups, Calls, Meetings, Thank Yous, Personal Touch
- Create and complete tasks on the go
- Linked to people profiles

### Messages (SMS)
- Real-time SMS conversations via Twilio
- Floating input with attachments
- Photo/document sending
- Text-to-speech for incoming messages
- Synced read status with web app

### Settings
- Profile management
- Contact sync from device
- Quick links to web dashboard
- Donation portal link sharing

## Tech Stack

- **Framework**: Expo SDK 53 with Expo Router (file-based routing)
- **Language**: TypeScript
- **Backend**: Supabase (PostgreSQL, Auth, Realtime, Storage)
- **State Management**: Zustand
- **Styling**: React Native StyleSheet with dynamic theming
- **Maps**: react-native-maps
- **Icons**: Lucide React Native + FontAwesome

## Getting Started

### Prerequisites
- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- Expo Go app on your phone (for development)
- Access to the DonorAlly Supabase project

### Installation

1. Clone the repository:
```bash
git clone https://github.com/Realmullens/DonorAllyApp.git
cd DonorAllyApp
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file:
```bash
cp .env.example .env
```

4. Configure environment variables in `.env`:
```
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_API_URL=https://your-donorally-web-app.vercel.app
```

5. Start the development server:
```bash
npx expo start --tunnel
```

6. Scan the QR code with Expo Go (Android) or Camera app (iOS)

### Building for Production

```bash
# iOS
eas build --platform ios

# Android
eas build --platform android

# Submit to stores
eas submit --platform ios
eas submit --platform android
```

## Project Structure

```
DonorAllyApp/
├── app/                    # Expo Router pages
│   ├── (auth)/            # Authentication screens
│   │   ├── _layout.tsx
│   │   └── login.tsx
│   ├── (tabs)/            # Main tab navigator
│   │   ├── _layout.tsx    # Tab bar configuration
│   │   ├── index.tsx      # Support dashboard
│   │   ├── people/        # People stack navigator
│   │   ├── assistant.tsx  # AI chat
│   │   ├── tasks.tsx      # Task management
│   │   ├── messages/      # SMS stack navigator
│   │   └── settings.tsx   # App settings
│   └── _layout.tsx        # Root layout with auth
├── components/            # Reusable components
│   ├── goals/            # Goal tracking components
│   ├── interactions/     # Interaction logging
│   ├── messages/         # Message attachments
│   ├── people/           # Person forms
│   └── ui/               # Common UI components
├── hooks/                # Custom React hooks
│   └── useTheme.ts       # Theme/dark mode hook
├── lib/                  # Utilities and services
│   ├── api/              # API helpers
│   ├── audio/            # Text-to-speech
│   ├── notifications/    # Push notifications
│   └── supabase/         # Supabase client
├── stores/               # Zustand state stores
│   └── auth-store.ts     # Authentication state
├── types/                # TypeScript definitions
│   └── database.ts       # Database types
└── constants/            # App constants
    └── Colors.ts         # Theme colors
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous/public key |
| `EXPO_PUBLIC_API_URL` | URL of the DonorAlly web app (for API calls) |

## Development Notes

### Dark Mode
The app fully supports dark mode, automatically following the device's system setting. Theme colors are defined in `constants/Colors.ts` and accessed via the `useTheme()` hook.

### Real-time Sync
Messages and data updates use Supabase Realtime subscriptions, so changes made on the web app appear instantly on mobile and vice versa.

### API Integration
Server-side operations (AI chat, SMS sending) are handled by the web app's API routes. The mobile app authenticates these requests using the user's Supabase session token.

### Voice Features
- **Voice Input**: Uses `expo-speech-recognition` (requires development build, not available in Expo Go)
- **Text-to-Speech**: Uses OpenAI's TTS API via the web app's API routes

## Related Projects

- **DonorAlly Web App**: [github.com/Realmullens/DonorAlly](https://github.com/Realmullens/DonorAlly) - The main Next.js web CRM

## License

Private repository - All rights reserved.
