import React from 'react';
import { View } from 'react-native';
import {
    House,
    Goal,
    LandPlot,
    Settings,
    ShieldCheck,
    User,
    Bell,
    Mail,
    Users,
    Search,
    MapPin,
    Calendar,
    Clock,
    Timer,
    Euro,
    Star,
    Check,
    X,
    Plus,
    ChevronRight,
    ChevronDown,
    Share2,
    LogOut,
    Lock,
    Globe,
    Info,
    TriangleAlert,
    Eye,
    Trophy,
    MessageCircle,
    Repeat,
    Map as MapIcon,
    SlidersHorizontal,
    Camera,
    Trash2,
    Ban,
    CreditCard,
    Hourglass,
    Wallet,
    Languages,
    Moon,
    Send,
    Navigation,
    Image as ImageIcon,
    CalendarX,
} from 'lucide-react-native';
import { colors } from '../../theme';

// Icons: Lucide (https://lucide.dev) — ISC licence, free for commercial use.
// Rendered through react-native-svg on iOS / Android and as inline SVG on web.
// Screens reference icons by semantic name so the set can be swapped in one place.
const ICONS = {
    home: House,
    ball: Goal,
    stadium: LandPlot,
    manage: Settings,
    shield: ShieldCheck,
    user: User,
    bell: Bell,
    mail: Mail,
    users: Users,
    search: Search,
    pin: MapPin,
    calendar: Calendar,
    clock: Clock,
    timer: Timer,
    euro: Euro,
    star: Star,
    starEmpty: Star,
    check: Check,
    close: X,
    plus: Plus,
    chevronRight: ChevronRight,
    chevronDown: ChevronDown,
    share: Share2,
    logout: LogOut,
    lock: Lock,
    globe: Globe,
    info: Info,
    warning: TriangleAlert,
    eye: Eye,
    trophy: Trophy,
    chat: MessageCircle,
    repeat: Repeat,
    map: MapIcon,
    filter: SlidersHorizontal,
    camera: Camera,
    trash: Trash2,
    ban: Ban,
    card: CreditCard,
    hourglass: Hourglass,
    wallet: Wallet,
    language: Languages,
    moon: Moon,
    send: Send,
    navigation: Navigation,
    image: ImageIcon,
    calendarOff: CalendarX,
};

const Icon = ({ name, size = 18, color = colors.text, strokeWidth = 2, style }) => {
    const Cmp = ICONS[name] || Info;
    const filled = name === 'star';
    return (
        <View style={[{ alignItems: 'center', justifyContent: 'center' }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Cmp size={size} color={color} strokeWidth={strokeWidth} fill={filled ? color : 'none'} />
        </View>
    );
};

export default Icon;
