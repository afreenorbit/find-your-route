import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  ScrollView, 
  Image, 
  ActivityIndicator, 
  Animated, 
  Easing,
  Platform,
  useWindowDimensions
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { 
  UploadCloud, 
  MapPin, 
  Compass, 
  Cpu, 
  Clock, 
  Database, 
  AlertCircle, 
  CheckCircle,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Navigation,
  Users,
  TrendingUp,
  Info,
  ArrowRight,
  Shield,
  Zap,
  Menu,
  ChevronRight,
  Leaf
} from 'lucide-react-native';
import Svg, { Circle, Line } from 'react-native-svg';

// Namma Metro Station Databases for local manual route planning
const PURPLE_LINE_STATIONS = [
  "Whitefield (Kadugodi)", "Hopefarm Channasandra", "Kadugodi Tree Park", "Pattandur Agrahara", "Sri Sathya Sai Hospital", "Nallurhalli", "Kundalahalli", "Seetharamapalya", "Hoodi", "Garudacharpalya", "Singayyanapalya", "Krishnarajapura (K.R. Pura)", "Benniganahalli", "Baiyappanahalli", "SV Road", "Indiranagar", "Halasuru", "Trinity", "Mahatma Gandhi Road", "Cubbon Park", "Vidhana Soudha", "Sir M. Visvesvaraya", "Nadaprabhu Kempegowda Station (Majestic)", "City Railway Station", "Magadi Road", "Hosahalli", "Vijayanagar", "Attiguppe", "Deepanjali Nagar", "Mysuru Road", "Pantharapalya", "Nayandahalli", "Rajarajeshwari Nagar", "Jnanabharathi", "Pattanagere", "Kengeri Bus Terminal", "Kengeri", "Challaghatta"
];

const GREEN_LINE_STATIONS = [
  "Madavara", "Chikkabidarakallu", "Manjunathanagara", "Nagasandra", "Dasarahalli", "Jalahalli", "Peenya Industry", "Peenya", "Goraguntepalya", "Yeshwanthpur", "Sandal Soap Factory", "Mahalakshmi", "Rajajinagar", "Mahakavi Kuvempu Road", "Srirampura", "Mantri Square Sampige Road", "Nadaprabhu Kempegowda Station (Majestic)", "Chickpet", "Krishna Rajendra Market", "National College", "Lalbagh", "South End Circle", "Jayanagar", "Rashtreeya Vidyalaya Road", "Banashankari", "Jaya Prakash Nagar", "Yelachenahalli", "Konanakunte Cross", "Doddakallasandra", "Vajarahalli", "Thalaghattapura", "Silk Institute"
];

// Simulated Live Service Alerts Data
const SERVICE_ALERTS = [
  "⊙ SYSTEM STATUS: All lines running normally. Average wait time: 4 mins.",
  "⊙ GREEN LINE: Minor delay of 2 mins near Nadaprabhu Kempegowda Station (Majestic) due to platform signaling upgrades.",
  "⊙ PURPLE LINE: High ridership reported at Indiranagar. Please space out boarding and utilize all carriage gates.",
  "⊙ NAMMA METRO: Cleanliness drive active at all terminal stations. Keep our metro pristine!",
  "⊙ COMMUTER NOTICE: Mobile ticket QR scanning is active. Upload your ticket in the route planner for instant AI guidance."
];


// Pexels Premium Transit Imagery URLs (Redesign v2)
const PEXELS_IMAGES = {
  blueTrainCommuter: "https://images.pexels.com/photos/19227949/pexels-photo-19227949.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 1
  platformLowAngle: "https://images.pexels.com/photos/12283946/pexels-photo-12283946.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 2
  tokyoCommuters: "https://images.pexels.com/photos/31461530/pexels-photo-31461530.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 3
  beijingSubwayCrowd: "https://images.pexels.com/photos/28114261/pexels-photo-28114261.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 4
  businessmanBoarding: "https://images.pexels.com/photos/9623667/pexels-photo-9623667.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 5
  trainPlatformMinimal: "https://images.pexels.com/photos/19479354/pexels-photo-19479354.jpeg?auto=compress&cs=tinysrgb&w=800", // Image 6
  metroTrainStation: "https://images.pexels.com/photos/12304699/pexels-photo-12304699.jpeg?auto=compress&cs=tinysrgb&w=800" // Image 7
};

// Markdown parsing engine
const renderMarkdown = (text: string) => {
  if (!text) return '';
  
  // Normalize newlines
  let processed = text.replace(/\r\n/g, '\n');
  const lines = processed.split('\n');
  let inList = false;
  let html = [];
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      continue;
    }
    
    // Inline bold: **text** -> <strong>text</strong>
    line = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    line = line.replace(/\*(.*?)\*/g, '<em>$1</em>'); // Inline italic
    
    // Header parsing
    if (line.startsWith('#')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      const match = line.match(/^(#+)\s*(.*)/);
      if (match) {
        html.push(`<h3>${match[2]}</h3>`);
      } else {
        html.push(`<h3>${line}</h3>`);
      }
    }
    // List item parsing
    else if (line.startsWith('*')) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      const itemText = line.substring(1).trim();
      html.push(`<li>${itemText}</li>`);
    }
    // Normal paragraphs
    else {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<p>${line}</p>`);
    }
  }
  
  if (inList) {
    html.push('</ul>');
  }
  
  return html.join('');
};

// React component to display parsed Markdown content elegantly
const MarkdownView = ({ text, style }: { text: string; style?: any }) => {
  const htmlContent = renderMarkdown(text);
  if (Platform.OS === 'web') {
    const flatStyle = StyleSheet.flatten(style);
    return React.createElement('div', {
      style: flatStyle,
      className: 'markdown-wrapper',
      dangerouslySetInnerHTML: { __html: htmlContent }
    });
  }
  // Native fallback
  return (
    <View style={style}>
      <Text style={{ color: '#4B5563', lineHeight: 22 }}>{text}</Text>
    </View>
  );
};

// Helper for dynamic responsive paddings using system values
function clampPadding(mobilePx: number, desktopPx: number) {
  return Platform.OS === 'web' ? `clamp(${mobilePx}px, 4vw, ${desktopPx}px)` as any : mobilePx;
}

export default function RoutePlannerDashboard() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const [scrollY, setScrollY] = useState<number>(0);

  // Navigation States
  const [inApp, setInApp] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'planner' | 'timings' | 'rush'>('planner');

  // OCR and Image States
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [useOriginal, setUseOriginal] = useState(false);
  const [uploadSummary, setUploadSummary] = useState('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  
  // OCR extraction results
  const [source, setSource] = useState<string>('');
  const [destination, setDestination] = useState<string>('');
  const [ocrText, setOcrText] = useState<string>('');

  // Autocomplete suggestions states
  const [sourceSuggestions, setSourceSuggestions] = useState<string[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<string[]>([]);
  const [showSourceDropdown, setShowSourceDropdown] = useState<boolean>(false);
  const [showDestDropdown, setShowDestDropdown] = useState<boolean>(false);

  // Consolidated unique stations list
  const ALL_STATIONS = Array.from(new Set([...PURPLE_LINE_STATIONS, ...GREEN_LINE_STATIONS]));

  const handleSourceChange = (text: string) => {
    setSource(text);
    if (text.trim().length > 0) {
      const matches = ALL_STATIONS.filter(s => s.toLowerCase().includes(text.toLowerCase())).slice(0, 5);
      setSourceSuggestions(matches);
      setShowSourceDropdown(true);
    } else {
      setSourceSuggestions([]);
      setShowSourceDropdown(false);
    }
  };

  const handleDestChange = (text: string) => {
    setDestination(text);
    if (text.trim().length > 0) {
      const matches = ALL_STATIONS.filter(s => s.toLowerCase().includes(text.toLowerCase())).slice(0, 5);
      setDestSuggestions(matches);
      setShowDestDropdown(true);
    } else {
      setDestSuggestions([]);
      setShowDestDropdown(false);
    }
  };

  const selectSourceStation = (station: string) => {
    setSource(station);
    setShowSourceDropdown(false);
  };

  const selectDestStation = (station: string) => {
    setDestination(station);
    setShowDestDropdown(false);
  };
  
  // Route and Guidance details
  const [routeInfo, setRouteInfo] = useState<any | null>(null);
  const [guidance, setGuidance] = useState<string>('');
  const [showStationsList, setShowStationsList] = useState<boolean>(false);
  
  // Telemetry Metrics
  const [provider, setProvider] = useState<string>('');
  const [cacheHit, setCacheHit] = useState<boolean | null>(null);
  const [fallbackUsed, setFallbackUsed] = useState<boolean | null>(null);
  const [metrics, setMetrics] = useState<any | null>(null);

  // Live System Clock State
  const [systemTime, setSystemTime] = useState<Date>(new Date());

  // Simulated service alerts state
  const [alertIndex, setAlertIndex] = useState<number>(0);

  // Interactive Animations States
  const [animateChart, setAnimateChart] = useState<boolean>(false);
  const [animateHeatmap, setAnimateHeatmap] = useState<boolean>(false);

  // Scanning animation reference (Native fallback)
  const scanAnimValue = useRef(new Animated.Value(0)).current;
  const scanAnimLoop = useRef<Animated.CompositeAnimation | null>(null);

  // Helper for line color mappings
  const getLineColor = (lineName: string) => {
    const name = (lineName || '').toLowerCase();
    if (name.includes('purple')) return '#7C3AED'; // Violet line accent
    if (name.includes('green')) return '#10B981'; // Green Line
    return '#0D9488'; // Default teal primary
  };

  // Determine dynamic rush occupancy configurations
  const getPeakRushPercentage = () => {
    const curHour = systemTime.getHours();
    const curMin = systemTime.getMinutes();
    const curTimeFloat = curHour + curMin / 60;
    
    const isMorningPeak = curTimeFloat >= 8 && curTimeFloat <= 10.5;
    const isEveningPeak = curTimeFloat >= 17.5 && curTimeFloat <= 20;
    
    if (isMorningPeak || isEveningPeak) {
      return { 
        percentage: 91, 
        label: 'Peak rush active', 
        desc: '### **Extremely Congested**\n* Platform density currently at maximum capacity.\n* Middle carriages are *highly crowded* near transfer junctions.\n* Expect boarding delays. Stand behind yellow lines.', 
        theme: '#F97316' // Coral accent for rush
      };
    } else if ((curTimeFloat >= 7 && curTimeFloat < 8) || (curTimeFloat > 10.5 && curTimeFloat <= 12) || (curTimeFloat >= 16 && curTimeFloat < 17.5) || (curTimeFloat > 20 && curTimeFloat <= 21.5)) {
      return { 
        percentage: 68, 
        label: 'Moderate rush active', 
        desc: '### **Moderate carriage density**\n* General seating is *limited* across all compartments.\n* Commuting is stable with standard departure schedules.\n* Low occupancy on terminal end carriages.', 
        theme: '#F59E0B' // Amber accent
      };
    } else {
      return { 
        percentage: 28, 
        label: 'Low rush active', 
        desc: '### **Comfortable seating available**\n* Excellent seating choices readily available on *all* coaches.\n* Quiet platform corridors with fast boarding.\n* Highly recommended time for relaxed commutes.', 
        theme: '#0D9488' // Teal accent
      };
    }
  };

  // Timings Engine: Departure Calculations
  const getUpcomingDepartures = (time: Date) => {
    const hours = time.getHours();
    const minutes = time.getMinutes();
    const seconds = time.getSeconds();
    const currentMins = hours * 60 + minutes + seconds / 60;
    
    const departures = [];
    
    if (currentMins < 300) {
      departures.push({ hour: 5, minute: 0, totalMinutes: 300, isTomorrow: false });
      departures.push({ hour: 5, minute: 6, totalMinutes: 306, isTomorrow: false });
      departures.push({ hour: 5, minute: 12, totalMinutes: 312, isTomorrow: false });
    } else if (currentMins >= 1380) {
      departures.push({ hour: 5, minute: 0, totalMinutes: 1740, isTomorrow: true });
      departures.push({ hour: 5, minute: 6, totalMinutes: 1746, isTomorrow: true });
      departures.push({ hour: 5, minute: 12, totalMinutes: 1752, isTomorrow: true });
    } else {
      let nextMinMultiple = Math.ceil((currentMins + 0.01) / 6) * 6;
      
      for (let i = 0; i < 3; i++) {
        const depMinTotal = nextMinMultiple + (i * 6);
        if (depMinTotal >= 1380) {
          departures.push({ hour: 5, minute: 0, totalMinutes: depMinTotal, isTomorrow: true });
        } else {
          const depHour = Math.floor(depMinTotal / 60) % 24;
          const depMin = depMinTotal % 60;
          departures.push({ hour: depHour, minute: depMin, totalMinutes: depMinTotal, isTomorrow: false });
        }
      }
    }
    
    return departures;
  };

  // Helper to format countdown minutes & seconds
  const formatCountdown = (depMins: number, isTomorrow: boolean) => {
    const curHours = systemTime.getHours();
    const curMins = systemTime.getMinutes();
    const curSecs = systemTime.getSeconds();
    const curTotalSecs = curHours * 3600 + curMins * 60 + curSecs;
    
    let depTotalSecs = depMins * 60;
    if (isTomorrow) {
      depTotalSecs = (24 * 60 + 5) * 60;
      const secsRemaining = depTotalSecs - curTotalSecs;
      const hoursRemaining = Math.floor(secsRemaining / 3600);
      return `Starts in ${hoursRemaining}h`;
    }
    
    const diffSecs = depTotalSecs - curTotalSecs;
    
    if (diffSecs <= 0) return "Departing now...";
    if (diffSecs < 60) return `${Math.floor(diffSecs)}s`;
    
    const mins = Math.floor(diffSecs / 60);
    const secs = Math.floor(diffSecs % 60);
    return `${mins}m ${secs < 10 ? '0' + secs : secs}s`;
  };

  const formatTimeStr = (h: number, m: number) => {
    return `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}`;
  };

  // Live seconds ticking
  useEffect(() => {
    const timer = setInterval(() => {
      setSystemTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Cycle Simulated Service Status Alerts every 12 seconds
  useEffect(() => {
    const alertTimer = setInterval(() => {
      setAlertIndex((prev) => (prev + 1) % SERVICE_ALERTS.length);
    }, 12000);
    return () => clearInterval(alertTimer);
  }, []);

  // Trigger tab animations when tab changes
  useEffect(() => {
    if (activeTab === 'rush') {
      setAnimateChart(false);
      setAnimateHeatmap(false);
      const t1 = setTimeout(() => setAnimateChart(true), 200);
      const t2 = setTimeout(() => setAnimateHeatmap(true), 350);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else {
      setAnimateChart(false);
      setAnimateHeatmap(false);
    }
  }, [activeTab]);

  // Inject Web-Only Google Fonts and Custom CSS Animations
  useEffect(() => {
    if (Platform.OS === 'web') {
      try {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&family=Plus+Jakarta+Sans:ital,wght@0,200..800;1,200..800&display=swap';
        document.head.appendChild(link);

        const style = document.createElement('style');
        style.type = 'text/css';
        style.textContent = `
          body {
            font-family: 'DM Sans', sans-serif;
            background-color: #F8FAF9;
            margin: 0;
            overflow-x: hidden;
          }
          
          /* Custom Markdown Style */
          .markdown-wrapper h3 {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-weight: 700;
            font-size: 16px;
            color: #111827;
            margin-top: 0;
            margin-bottom: 8px;
          }
          .markdown-wrapper p {
            font-size: 14px;
            line-height: 22px;
            color: #4B5563;
            margin-top: 0;
            margin-bottom: 12px;
          }
          .markdown-wrapper ul {
            margin: 0 0 12px 20px;
            padding: 0;
          }
          .markdown-wrapper li {
            font-size: 14px;
            line-height: 22px;
            color: #4B5563;
            margin-bottom: 6px;
          }

          /* Transitions and Animations */
          @keyframes wordUp {
            from { opacity: 0; transform: translateY(18px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .word-up {
            display: inline-block;
            opacity: 0;
            animation: wordUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }

          @keyframes float {
            0% { transform: translateY(0) rotate(-3deg); }
            50% { transform: translateY(-10px) rotate(-3deg); }
            100% { transform: translateY(0) rotate(-3deg); }
          }
          .floating-hero-image {
            animation: float 6s ease-in-out infinite;
          }

          @keyframes flip {
            0% { transform: scaleY(1); opacity: 1; }
            50% { transform: scaleY(0); opacity: 0.6; }
            100% { transform: scaleY(1); opacity: 1; }
          }
          .digit-flip {
            display: inline-block;
            animation: flip 1.2s infinite ease-in-out;
          }

          @keyframes pulseRing {
            0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(13, 148, 136, 0.5); }
            70% { transform: scale(1.1); box-shadow: 0 0 0 10px rgba(13, 148, 136, 0); }
            100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(13, 148, 136, 0); }
          }
          .pulse-ring-immediate {
            position: relative;
          }
          .pulse-ring-immediate::after {
            content: '';
            position: absolute;
            top: -2px; left: -2px; right: -2px; bottom: -2px;
            border-radius: 100px;
            border: 2px solid #0D9488;
            animation: pulseRing 1.5s infinite ease-out;
          }

          @keyframes scanLine {
            0% { top: 0%; }
            50% { top: 96%; }
            100% { top: 0%; }
          }
          .scan-line-anim {
            animation: scanLine 2s infinite linear;
          }

          @keyframes drawSVGLine {
            from { stroke-dashoffset: 120; }
            to { stroke-dashoffset: 0; }
          }
          .draw-svg-line-anim {
            stroke-dasharray: 120;
            stroke-dashoffset: 120;
            animation: drawSVGLine 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }

          @keyframes drawHorizontalLine {
            from { stroke-dashoffset: 300; }
            to { stroke-dashoffset: 0; }
          }
          .draw-horizontal-line-anim {
            stroke-dasharray: 300;
            stroke-dashoffset: 300;
            animation: drawHorizontalLine 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }

          .donut-ring-anim {
            transition: stroke-dashoffset 1.2s cubic-bezier(0.16, 1, 0.3, 1);
          }

          @keyframes scaleIn {
            from { transform: scale(0); opacity: 0; }
            to { transform: scale(1); opacity: 1; }
          }
          .itinerary-dot-anim {
            animation: scaleIn 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            transform: scale(0);
          }

          .heatmap-coach-fill {
            transition: width 0.8s cubic-bezier(0.16, 1, 0.3, 1);
          }

          .hour-bar-fill {
            transition: height 1s cubic-bezier(0.16, 1, 0.3, 1);
          }

          .hover-card {
            transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .hover-card:hover {
            transform: translateY(-4px);
            box-shadow: 0 12px 24px -10px rgba(17, 24, 39, 0.08);
          }

          .hover-coach {
            transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          }
          .hover-coach:hover {
            transform: scale(1.03);
          }

          .tab-content-anim {
            animation: tabFadeIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          @keyframes tabFadeIn {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
          }

          .blur-nav {
            backdrop-filter: blur(12px);
            background-color: rgba(248, 250, 249, 0.8) !important;
            border-bottom: 1px solid #E5E7EB !important;
          }
        `;
        document.head.appendChild(style);
      } catch (e) {
        console.warn('Could not inject web styles:', e);
      }
    }
  }, []);

  // Native Scanning Animation Trigger
  useEffect(() => {
    if (loading) {
      scanAnimValue.setValue(0);
      scanAnimLoop.current = Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnimValue, {
            toValue: 1,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(scanAnimValue, {
            toValue: 0,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          })
        ])
      );
      scanAnimLoop.current.start();
    } else {
      if (scanAnimLoop.current) {
        scanAnimLoop.current.stop();
      }
      scanAnimValue.setValue(0);
    }
  }, [loading]);

  const requestPermissions = async () => {
    if (Platform.OS !== 'web') {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        setError('Media library permission is required to upload tickets.');
        return false;
      }
    }
    return true;
  };

  // Image Picking
  const pickImage = async () => {
    setError(null);
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 1,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        const selectedUri = asset.uri;
        setImageUri(selectedUri);
        
        // Reset previous results
        setSource('');
        setDestination('');
        setOcrText('');
        setRouteInfo(null);
        setGuidance('');
        setMetrics(null);
        setProvider('');
        setCacheHit(null);
        setFallbackUsed(null);
        
        await uploadTicket(asset);
      }
    } catch (err: any) {
      setError(`Failed to pick image: ${err.message || err}`);
    }
  };

  // Upload Ticket to OCR Backend
  const uploadTicket = async (asset: ImagePicker.ImagePickerAsset) => {
    setLoading(true);
    setError(null);
    setUploadSummary('');

    try {
      const originalBlob = Platform.OS === 'web'
        ? asset.file ?? await (await fetch(asset.uri)).blob()
        : undefined;
      const originalBytes = originalBlob?.size ?? asset.fileSize;
      let optimized: { uri: string; blob?: Blob } | undefined;
      if (!useOriginal && Math.max(asset.width, asset.height) > 960) {
        try {
          const context = ImageManipulator.manipulate(asset.uri);
          try {
            context.resize(asset.width >= asset.height ? { width: 960 } : { height: 960 });
            const image = await context.renderAsync();
            try {
              const resized = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.86 });
              if (Platform.OS === 'web') {
                try {
                  const blob = await (await fetch(resized.uri)).blob();
                  if (!originalBytes || blob.size < originalBytes) optimized = { uri: resized.uri, blob };
                } finally {
                  URL.revokeObjectURL(resized.uri);
                }
              } else {
                optimized = { uri: resized.uri };
              }
            } finally {
              image.release();
            }
          } finally {
            context.release();
          }
        } catch {
          // Keep ticket upload available when local decoding or conversion fails.
        }
      }

      async function send(variant?: { uri: string; blob?: Blob }) {
        const body = new FormData();
        const blob = variant?.blob ?? originalBlob;
        if (blob) {
          body.append('file', blob, variant ? 'ticket.jpg' : asset.fileName ?? 'ticket');
        } else {
          body.append('file', {
            uri: variant?.uri ?? asset.uri,
            name: variant ? 'ticket.jpg' : asset.fileName ?? 'ticket.jpg',
            type: variant ? 'image/jpeg' : asset.mimeType ?? 'image/jpeg',
          } as unknown as Blob);
        }
        const base = process.env.EXPO_PUBLIC_ROUTE_API_URL ?? 'http://127.0.0.1:8000';
        const response = await fetch(`${base.replace(/\/$/, '')}/route/image`, {
          method: 'POST', body, headers: { Accept: 'application/json' },
        });
        if (response.status === 503 && response.headers.has('Retry-After')) {
          throw new Error('Ticket scanning is busy. Try again shortly.');
        }
        if (!response.ok) throw new Error(`Server returned status code ${response.status}`);
        return response.json();
      }

      let data = await send(optimized);
      const retried = !!(optimized && data.error && !data.route_info);
      if (retried) data = await send();
      if (retried) {
        setUploadSummary('Resized scan could not resolve a route. Original image uploaded.');
      } else if (optimized) {
        const resizedBytes = optimized.blob?.size;
        setUploadSummary(resizedBytes && originalBytes
          ? `Resized before upload · ${Math.round(resizedBytes / 1024)} KB from ${Math.round(originalBytes / 1024)} KB`
          : 'Resized before upload · 960 px maximum');
      } else {
        setUploadSummary(originalBytes
          ? `Original upload · ${Math.round(originalBytes / 1024)} KB`
          : 'Original image uploaded');
      }

      if (data.error) {
        setError(data.error);
        if (data.ocr_text) {
          setOcrText(data.ocr_text);
        }
      } else {
        // Extract endpoints
        setSource(data.source || '');
        setDestination(data.destination || '');
        setOcrText(data.ocr_text || '');
        
        // Set metrics & guidance
        setRouteInfo(data.route_info || null);
        setGuidance(data.response || '');
        setProvider(data.provider || '');
        setCacheHit(data.cache_hit || false);
        setFallbackUsed(data.fallback_used || false);
        setMetrics(data.metrics || null);
      }
    } catch (err: any) {
      setError(`Extraction failed: ${err.message || 'Check connection to backend server.'}`);
    } finally {
      setLoading(false);
    }
  };

  // Local Station routing calculations
  const triggerManualRecalculate = async () => {
    if (!source.trim() || !destination.trim()) {
      setError('Please select both starting and destination terminals.');
      return;
    }
    
    setError(null);
    setLoading(true);
    
    try {
      const normSource = source.trim().toLowerCase();
      const normDest = destination.trim().toLowerCase();
      
      const findStationMatch = (typed: string, stations: string[]) => {
        return stations.find(s => s.toLowerCase().includes(typed) || typed.includes(s.toLowerCase()));
      };

      let matchedLine: string | null = null;
      let matchedStopsList: string[] = [];
      
      const purpleSrc = findStationMatch(normSource, PURPLE_LINE_STATIONS);
      const purpleDest = findStationMatch(normDest, PURPLE_LINE_STATIONS);
      
      if (purpleSrc && purpleDest) {
        matchedLine = "Purple Line";
        const idx1 = PURPLE_LINE_STATIONS.indexOf(purpleSrc);
        const idx2 = PURPLE_LINE_STATIONS.indexOf(purpleDest);
        const minIdx = Math.min(idx1, idx2);
        const maxIdx = Math.max(idx1, idx2);
        matchedStopsList = PURPLE_LINE_STATIONS.slice(minIdx, maxIdx + 1);
        if (idx1 > idx2) {
          matchedStopsList.reverse();
        }
      } else {
        const greenSrc = findStationMatch(normSource, GREEN_LINE_STATIONS);
        const greenDest = findStationMatch(normDest, GREEN_LINE_STATIONS);
        
        if (greenSrc && greenDest) {
          matchedLine = "Green Line";
          const idx1 = GREEN_LINE_STATIONS.indexOf(greenSrc);
          const idx2 = GREEN_LINE_STATIONS.indexOf(greenDest);
          const minIdx = Math.min(idx1, idx2);
          const maxIdx = Math.max(idx1, idx2);
          matchedStopsList = GREEN_LINE_STATIONS.slice(minIdx, maxIdx + 1);
          if (idx1 > idx2) {
            matchedStopsList.reverse();
          }
        }
      }

      if (matchedLine) {
        setSource(matchedStopsList[0]);
        setDestination(matchedStopsList[matchedStopsList.length - 1]);
        
        const info = {
          line: matchedLine,
          stops: matchedStopsList.length - 1,
          stations_between: matchedStopsList
        };
        
        setRouteInfo(info);
        setGuidance(`### **AI travel guidance**\n* Direct journey on Namma Metro **${matchedLine}**.\n* Board the train towards *${matchedStopsList[matchedStopsList.length - 1]}*.\n* Estimated travel duration is **${info.stops * 2} minutes** across **${info.stops} stations**.\n* *Simplicity rating:* **Excellent (interchanges: 0)**.\n\n### **Interchange guide**\n* No interchange required. Keep your ticket handy for automated exit gate scanning.`);
        setProvider('Local Station Resolver');
        setCacheHit(true);
        setFallbackUsed(false);
        setMetrics({
          cache_hit: true,
          cache_size: 12,
          ocr_time_sec: 0.000,
          total_duration_sec: 0.045
        });
      } else {
        setError('No direct route found. Verify station names match Purple or Green Line databases.');
      }
    } catch (err: any) {
      setError(`Manual routing error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const scanLineTranslate = scanAnimValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '98%']
  });

  // Staggered Title word-up helper
  const renderStaggeredTitle = (text: string) => {
    const words = text.split(/\s+/);
    return (
      <Text style={[styles.heroMainTitle, isMobile && { fontSize: 44, lineHeight: 48 }]}>
        {words.map((word, idx) => (
          <Text 
            key={idx} 
            className="word-up" 
            style={[{ animationDelay: `${idx * 80}ms` } as any]}
          >
            {word}{' '}
          </Text>
        ))}
      </Text>
    );
  };

  // -------------------------------------------------------------
  // LANDING PAGE VIEW
  // -------------------------------------------------------------
  if (!inApp) {
    return (
      <ScrollView 
        style={styles.lightContainer} 
        contentContainerStyle={styles.landingScrollContent}
        onScroll={(e) => setScrollY(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        {/* Sticky Header with logo & System pulsing dot */}
        <View style={[
          styles.landingHeader,
          scrollY > 60 ? styles.landingHeaderScrolled : null,
          isMobile && { flexDirection: 'column', gap: 12, paddingVertical: 12, height: 'auto', marginBottom: 20 }
        ]}>
          <View style={styles.lightLogoBadge}>
            <Compass color="#0D9488" size={22} style={styles.logoIcon} />
            <Text style={styles.lightLogoText}>Find Your Route</Text>
          </View>
          <View style={styles.lightOnlineBadge}>
            <View style={[styles.lightOnlineDot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.lightOnlineText}>System operational</Text>
          </View>
        </View>

        {/* SECTION 1: EDITORIAL HERO */}
        <View style={[styles.heroGrid, isMobile && { flexDirection: 'column', gap: 32 }]}>
          <View style={styles.heroLeft}>
            <View style={styles.lightOnlineBadgeCompact}>
              <View style={[styles.lightOnlineDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.lightOnlineTextCompact}>LIVE SYSTEM OPERATIONAL</Text>
            </View>
            {renderStaggeredTitle("Revolutionizing Metro Transit")}
            <Text style={styles.heroSubTitle}>
              Experience a premium civic utility designed with calm confidence, featuring server-side OCR ticket reading, real-time ticking schedules, and live coach occupancy heatmaps.
            </Text>
            <TouchableOpacity 
              style={styles.lightCtaButton} 
              onPress={() => setInApp(true)}
            >
              <Text style={styles.lightCtaText}>Launch application</Text>
              <ArrowRight color="#FFFFFF" size={18} />
            </TouchableOpacity>
          </View>

          <View style={styles.heroRight}>
            <View style={styles.heroBlob}>
              <View style={styles.heroBlobCircle} />
            </View>
            <View style={[styles.heroImgContainer, Platform.OS === 'web' && { animation: 'float 6s ease-in-out infinite', transform: 'rotate(-3deg)' } as any]}>
              <Image 
                source={{ uri: PEXELS_IMAGES.blueTrainCommuter }} 
                style={styles.heroImage} 
                resizeMode="cover" 
              />
              <View style={styles.heroOverlay} />
            </View>
          </View>
        </View>

        {/* SECTION 2: STATS BAR */}
        <View style={[styles.statsBar, isMobile && { flexDirection: 'column', gap: 24, paddingVertical: 32 }]}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>2.4M<Text style={styles.statNumberAccent}>+</Text></Text>
            <Text style={styles.statLabel}>Daily commutes served</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>99.8<Text style={styles.statNumberAccent}>%</Text></Text>
            <Text style={styles.statLabel}>API uptime guaranteed</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>12</Text>
            <Text style={styles.statLabel}>Transit lines covered</Text>
          </View>
        </View>

        {/* SECTION 3: FEATURES GRID */}
        <View style={styles.advantagesSection}>
          <Text style={[styles.sectionHeading, isMobile && { fontSize: 32 }]}>Built for modern commuters</Text>
          <Text style={styles.sectionSubtitle}>Discover a comprehensive suite of tools designed to make planning your urban transit seamless.</Text>

          <View style={[styles.advGridRedesign, isMobile && { flexDirection: 'column' }]}>
            <View style={[styles.lightAdvCardRedesign, { backgroundColor: '#ECFDF5', borderColor: '#D1FAE5' }, isMobile && { minWidth: '100%' }]}>
              <View style={[styles.lightAdvIconBoxRedesign, { backgroundColor: 'rgba(13, 148, 136, 0.08)' }]}>
                <UploadCloud color="#0D9488" size={24} />
              </View>
              <Text style={styles.lightAdvCardTitleRedesign}>Automated ticket parsing</Text>
              <Text style={styles.lightAdvCardDescRedesign}>
                Snap a photo of your Namma Metro ticket. Our backend OCR engine extracts starting and ending stations instantly.
              </Text>
            </View>

            <View style={[styles.lightAdvCardRedesign, { backgroundColor: '#EDE9FE', borderColor: '#DDD6FE' }, isMobile && { minWidth: '100%' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.lightAdvIconBoxRedesign, { backgroundColor: 'rgba(124, 58, 237, 0.08)' }]}>
                  <Cpu color="#7C3AED" size={24} />
                </View>
                <Image 
                  source={{ uri: PEXELS_IMAGES.trainPlatformMinimal }} 
                  style={styles.cardThumbnailInset}
                  resizeMode="cover"
                />
              </View>
              <Text style={styles.lightAdvCardTitleRedesign}>Contextual AI guidance</Text>
              <Text style={styles.lightAdvCardDescRedesign}>
                Get intelligent route suggestions, station interchange walking guides, and simplicity ratings calculated instantly.
              </Text>
            </View>

            <View style={[styles.lightAdvCardRedesign, { backgroundColor: '#FFFBEB', borderColor: '#FEF3C7' }, isMobile && { minWidth: '100%' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.lightAdvIconBoxRedesign, { backgroundColor: 'rgba(245, 158, 11, 0.08)' }]}>
                  <Clock color="#F59E0B" size={24} />
                </View>
                <View style={styles.cardLiveClockMockup}>
                  <Text style={styles.cardClockMockupText}>
                    {systemTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                  <View style={styles.cardClockMockupPulse} />
                </View>
              </View>
              <Text style={styles.lightAdvCardTitleRedesign}>Live ticking timetable</Text>
              <Text style={styles.lightAdvCardDescRedesign}>
                Stay ahead of schedule. Coordinates with system time to count down the exact minutes to the next departures.
              </Text>
            </View>

            <View style={[styles.lightAdvCardRedesign, { backgroundColor: '#FFF7ED', borderColor: '#FFEDD5' }, isMobile && { minWidth: '100%' }]}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.lightAdvIconBoxRedesign, { backgroundColor: 'rgba(249, 115, 22, 0.08)' }]}>
                  <Users color="#F97316" size={24} />
                </View>
                <View style={styles.cardCoachMockupRow}>
                  <View style={[styles.cardCoachMockupBox, { backgroundColor: '#10B981' }]} />
                  <View style={[styles.cardCoachMockupBox, { backgroundColor: '#EF4444' }]} />
                  <View style={[styles.cardCoachMockupBox, { backgroundColor: '#10B981' }]} />
                </View>
              </View>
              <Text style={styles.lightAdvCardTitleRedesign}>Carriage occupancy heatmap</Text>
              <Text style={styles.lightAdvCardDescRedesign}>
                Know where to stand. Visual carriage heatmaps show exactly which compartments are empty, moderate, or highly crowded.
              </Text>
            </View>
          </View>
        </View>

        {/* SECTION 4: FULL-BLEED TOKYO CITYSCAPE BANNER */}
        <View style={styles.fullBleedSection}>
          <Image 
            source={{ uri: PEXELS_IMAGES.tokyoCommuters }} 
            style={styles.fullBleedBgImage} 
            resizeMode="cover"
          />
          <View style={styles.fullBleedOverlay} />
          
          <View style={styles.fullBleedContent}>
            <View style={styles.fullBleedTealPill}>
              <Compass color="#FFFFFF" size={12} style={{ marginRight: 6 }} />
              <Text style={styles.fullBleedTealPillText}>Namma Metro · Purple & Green Lines</Text>
            </View>
            <Text style={[styles.fullBleedHeadline, isMobile && { fontSize: 32 }]}>
              Your city. Simplified.
            </Text>
            <Text style={styles.fullBleedSubtitle}>
              Clean visual timelines show exactly where you are and where you need to transfer.
            </Text>
          </View>
        </View>

        {/* SECTION 5: PLANNER PREVIEW */}
        <View style={[styles.plannerPreviewSection, isMobile && { flexDirection: 'column', gap: 32 }]}>
          <View style={styles.plannerPreviewLeft}>
            <Text style={[styles.sectionHeadingLeft, isMobile && { fontSize: 32 }]}>Plan your journey in seconds</Text>
            <Text style={styles.sectionSubtitleLeft}>
              Say goodbye to complicated maps. Just snap your journey ticket or search terminal stations to unlock live transit schedules.
            </Text>
            
            <View style={styles.plannerFeaturesList}>
              <View style={styles.plannerFeatureItem}>
                <View style={styles.plannerFeatureDot} />
                <Text style={styles.plannerFeatureText}>Instant station-to-station route drawing</Text>
              </View>
              <View style={styles.plannerFeatureItem}>
                <View style={styles.plannerFeatureDot} />
                <Text style={styles.plannerFeatureText}>Calculates accurate travel timings and total stops</Text>
              </View>
              <View style={styles.plannerFeatureItem}>
                <View style={styles.plannerFeatureDot} />
                <Text style={styles.plannerFeatureText}>Unlocks platform congestion heatmaps automatically</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.lightCtaButton, { marginTop: 12 }]}
              onPress={() => setInApp(true)}
            >
              <Text style={styles.lightCtaText}>Try route planner</Text>
              <ArrowRight color="#FFFFFF" size={16} />
            </TouchableOpacity>
          </View>

          <View style={styles.plannerPreviewRight}>
            <View style={styles.previewImageCardContainer}>
              <Image 
                source={{ uri: PEXELS_IMAGES.platformLowAngle }} 
                style={styles.previewImageCard}
                resizeMode="cover"
              />
              <View style={styles.previewImageOverlay} />
              
              <View style={styles.previewFloatingConsoleCard}>
                <View style={styles.consoleCardHeader}>
                  <View style={styles.consoleCardDot} />
                  <Text style={styles.consoleCardTitle}>ROUTE PREVIEW</Text>
                </View>
                <View style={styles.consoleCardBody}>
                  <Text style={styles.consoleCardText}>Indiranagar → Majestic</Text>
                  <Text style={styles.consoleCardSubtext}>Green line connection active</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* SECTION 6: CROWD CONTROL */}
        <View style={[styles.crowdControlPromoSection, isMobile && { flexDirection: 'column', gap: 32 }]}>
          <View style={styles.crowdControlPromoLeft}>
            <View style={styles.coralAlertBadge}>
              <Text style={styles.coralAlertBadgeText}>REAL-TIME RUSH TELEMETRY</Text>
            </View>
            <Text style={[styles.sectionHeadingLeft, isMobile && { fontSize: 32 }]}>Avoid the platform rush</Text>
            <Text style={styles.sectionSubtitleLeft}>
              Our carriage occupancy heatmaps guide you to the exact coach that has the lowest rush, letting you board calmly and travel comfortably.
            </Text>

            <View style={styles.densitySampleCard}>
              <View style={styles.densitySampleHeader}>
                <Text style={styles.densitySampleTitle}>PLATFORM CONGESTION</Text>
                <Text style={styles.densitySamplePercent}>91% HIGH DENSITY</Text>
              </View>
              <Text style={styles.densitySampleDesc}>
                Coaches 3 and 4 are highly crowded near Majestic stairs. Board at Coach 1 or 6 for a relaxed, empty commute.
              </Text>
            </View>
          </View>

          <View style={styles.crowdControlPromoRight}>
            <Image 
              source={{ uri: PEXELS_IMAGES.businessmanBoarding }} 
              style={styles.crowdPromoImage}
              resizeMode="cover"
            />
            <View style={styles.crowdPromoOverlay} />
          </View>
        </View>

        {/* SECTION 7: FOOTER CTA */}
        <View style={styles.footerPromoSection}>
          <Image 
            source={{ uri: PEXELS_IMAGES.beijingSubwayCrowd }} 
            style={styles.footerPromoBgImage}
            resizeMode="cover"
          />
          <View style={styles.footerPromoBgOverlay} />
          <View style={styles.footerPromoContent}>
            <Text style={[styles.footerPromoHeadline, isMobile && { fontSize: 32 }]}>
              Join smarter commuters
            </Text>
            <Text style={styles.footerPromoSubtitle}>
              Access real-time metro timetables, dynamic route planning, and occupancy insights in a beautiful, responsive civic platform.
            </Text>
            
            <TouchableOpacity 
              style={[styles.lightCtaButton, { alignSelf: 'center', marginTop: 10 }]} 
              onPress={() => setInApp(true)}
            >
              <Text style={styles.lightCtaText}>Enter application dashboard</Text>
              <ArrowRight color="#FFFFFF" size={18} />
            </TouchableOpacity>

            <Text style={styles.lightFooterCopyrightRedesign}>
              © 2026 Find Your Route Group. Built for modern civic mobility.
            </Text>
          </View>
        </View>

      </ScrollView>
    );
  }

  // -------------------------------------------------------------
  // IN-APP DASHBOARD
  // -------------------------------------------------------------
  const adviceText = `### Platform boarding advice\n* Highly recommended to board at **Coach 1** or **Coach 6** (train terminal ends).\n* Platform stairs and escalators at major hubs like *Majestic* and *MG Road* align primarily with **Coaches 3 and 4**, causing extreme local passenger crowding in those middle cabins.`;
  const rush = getPeakRushPercentage();

  return (
    <View style={styles.lightAppContainer}>
      {/* Sticky App Header */}
      <View style={[styles.appHeader, scrollY > 40 ? styles.landingHeaderScrolled : null]}>
        <TouchableOpacity 
          style={styles.lightExitAppButton}
          onPress={() => setInApp(false)}
        >
          <Text style={styles.lightExitAppButtonText}>← Exit to landing</Text>
        </TouchableOpacity>
        
        <View style={styles.lightLogoBadge}>
          <Compass color="#0D9488" size={18} style={styles.logoIcon} />
          <Text style={styles.lightLogoText}>⊙ Find Your Route</Text>
        </View>

        {isMobile ? (
          <TouchableOpacity onPress={() => setActiveTab(activeTab === 'planner' ? 'timings' : activeTab === 'timings' ? 'rush' : 'planner')}>
            <Menu color="#0D9488" size={24} />
          </TouchableOpacity>
        ) : <View style={{ width: 100 }} />}
      </View>

      {/* Simulated Live Service Ticker Banner */}
      <View style={styles.tickerContainer}>
        <View style={styles.tickerPulseCircle} />
        <Text style={styles.tickerText}>{SERVICE_ALERTS[alertIndex]}</Text>
      </View>

      {/* Main App Layout */}
      <View style={styles.appShellBody}>
        {/* Desktop Sticky Left Sidebar Tab Navigation */}
        {!isMobile && (
          <View style={styles.desktopSidebar}>
            <View style={styles.sidebarHeader}>
              <Text style={styles.sidebarHeaderLabel}>DASHBOARD MENUS</Text>
            </View>
            <TouchableOpacity 
              style={[styles.sidebarTab, activeTab === 'planner' ? styles.sidebarTabActive : null]}
              onPress={() => setActiveTab('planner')}
            >
              <Compass color={activeTab === 'planner' ? '#0D9488' : '#6B7280'} size={20} />
              <Text style={[styles.sidebarTabLabel, activeTab === 'planner' ? styles.sidebarTabLabelActive : null]}>Planner</Text>
              <ChevronRight color={activeTab === 'planner' ? '#0D9488' : '#9CA3AF'} size={14} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.sidebarTab, activeTab === 'timings' ? styles.sidebarTabActive : null]}
              onPress={() => setActiveTab('timings')}
            >
              <Clock color={activeTab === 'timings' ? '#0D9488' : '#6B7280'} size={20} />
              <Text style={[styles.sidebarTabLabel, activeTab === 'timings' ? styles.sidebarTabLabelActive : null]}>Schedules</Text>
              <ChevronRight color={activeTab === 'timings' ? '#0D9488' : '#9CA3AF'} size={14} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.sidebarTab, activeTab === 'rush' ? styles.sidebarTabActive : null]}
              onPress={() => setActiveTab('rush')}
            >
              <Users color={activeTab === 'rush' ? '#0D9488' : '#6B7280'} size={20} />
              <Text style={[styles.sidebarTabLabel, activeTab === 'rush' ? styles.sidebarTabLabelActive : null]}>Crowd control</Text>
              <ChevronRight color={activeTab === 'rush' ? '#0D9488' : '#9CA3AF'} size={14} style={{ marginLeft: 'auto' }} />
            </TouchableOpacity>
          </View>
        )}

        {/* Scrollable Dashboard View */}
        <ScrollView 
          style={styles.dashboardContainer} 
          contentContainerStyle={[styles.dashboardScrollContent, isMobile ? { paddingBottom: 120 } : null]}
          onScroll={(e) => setScrollY(e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
        >
          {/* Main Content Area Container */}
          <View style={styles.appViewMaxContainer} className="tab-content-anim">
            {error && (
              <View style={styles.lightErrorCard}>
                <AlertCircle color="#EF4444" size={18} />
                <Text style={styles.lightErrorText}>{error}</Text>
              </View>
            )}

            {/* =========================================================
                TAB 1: PLANNER
                ========================================================= */}
            {activeTab === 'planner' && (
              <View style={styles.tabContentWrapper}>
                {/* Hero Platform Angle Strip Banner */}
                <View style={styles.appHeroBannerContainer}>
                  <Image source={{ uri: PEXELS_IMAGES.platformLowAngle }} style={styles.appHeroBannerImage} resizeMode="cover" />
                  <View style={styles.appHeroBannerOverlay} />
                  <Text style={styles.appHeroBannerTitle}>Plan your journey</Text>
                </View>

                <View style={[styles.gridContainer, isMobile && { flexDirection: 'column' }]}>
                  {/* Left: Scanned Ticket Card */}
                  <View style={[styles.leftColumn, isMobile && { minWidth: '100%', flex: undefined }]}>
                    <View style={styles.lightGlassCard}>
                      <Text style={styles.lightCardTitle}>Metro ticket upload</Text>
                      <Text style={styles.lightCardDescription}>
                        Upload or capture an image of your physical Namma Metro ticket.
                      </Text>

                      <TouchableOpacity 
                        onPress={pickImage} 
                        style={[
                          styles.lightUploadZone, 
                          imageUri ? styles.lightUploadZoneActive : null,
                          loading ? styles.lightUploadZoneLoading : null
                        ]}
                        disabled={loading}
                      >
                        {imageUri ? (
                          <View style={styles.previewContainer}>
                            <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
                            {loading && (
                              <View className="scan-line-anim" style={styles.lightScanningLine} />
                            )}
                            <View style={styles.lightChangeImageOverlay}>
                              <RotateCw color="#111827" size={14} />
                              <Text style={styles.lightChangeImageText}>Change ticket</Text>
                            </View>
                          </View>
                        ) : (
                          <View style={styles.uploadPlaceholder}>
                            <View style={styles.lightUploadIconCircle}>
                              <UploadCloud color="#0D9488" size={24} />
                            </View>
                            <Text style={styles.lightUploadText}>Select ticket image</Text>
                            <Text style={styles.lightUploadSubtext}>Supports JPG and PNG formats</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        accessibilityRole="switch"
                        accessibilityLabel="Send original image"
                        accessibilityState={{ checked: useOriginal }}
                        disabled={loading}
                        onPress={() => setUseOriginal((value) => !value)}
                        style={{ marginTop: 12, alignSelf: 'flex-start' }}
                      >
                        <Text style={styles.lightUploadSubtext}>
                          {useOriginal ? 'Original image on' : 'Send original image'}
                        </Text>
                      </TouchableOpacity>
                      {!!uploadSummary && (
                        <Text accessibilityLiveRegion="polite" style={styles.uploadResult}>
                          {uploadSummary}
                        </Text>
                      )}

                      {loading && (
                        <View style={styles.lightScanningStatusContainer}>
                          <ActivityIndicator color="#0D9488" size="small" />
                          <Text style={styles.lightScanningStatusText}>
                            Running OCR ticket scan engines...
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {/* Right: Journey Inputs Card */}
                  <View style={[styles.rightColumn, isMobile && { minWidth: '100%', flex: undefined }]}>
                    <View style={styles.lightGlassCard}>
                      <Text style={styles.lightCardTitle}>Journey terminals</Text>
                      <Text style={styles.lightCardDescription}>
                        Station fields extract automatically from ticket scans, or can be queried manually.
                      </Text>

                      <View style={styles.terminalContainer}>
                        {/* Connecting Dot-Line Drawing via real SVG */}
                        <View style={styles.connectionLineContainer}>
                          <Svg width="20" height="120" viewBox="0 0 20 120">
                            <Circle cx="10" cy="10" r="5" stroke={source ? '#7C3AED' : '#E2E8F0'} strokeWidth="2" fill="#FFFFFF" />
                            <Line 
                              x1="10" 
                              y1="15" 
                              x2="10" 
                              y2="105" 
                              stroke={routeInfo ? '#0D9488' : '#E2E8F0'} 
                              strokeWidth="2.5" 
                              {...({ className: routeInfo ? "draw-svg-line-anim" : "" } as any)} 
                              strokeDasharray={routeInfo ? "0" : "4,4"} 
                            />
                            <Circle cx="10" cy="110" r="5" stroke={destination ? '#10B981' : '#E2E8F0'} strokeWidth="2" fill="#FFFFFF" />
                          </Svg>
                        </View>

                        <View style={styles.inputsWrapper}>
                          <View style={[styles.inputGroup, styles.inputGroupSource]}>
                            <Text style={styles.lightInputLabel}>SOURCE STATION</Text>
                            <View style={styles.lightInputContainer}>
                              <MapPin color={source ? '#7C3AED' : '#9CA3AF'} size={16} style={styles.inputIcon} />
                              <TextInput
                                style={styles.lightTextInput}
                                value={source}
                                onChangeText={handleSourceChange}
                                placeholder={loading ? "Scanning ticket..." : "e.g., Cubbon Park"}
                                placeholderTextColor="#9CA3AF"
                                editable={!loading}
                                onBlur={() => setTimeout(() => setShowSourceDropdown(false), 250)}
                                onFocus={() => {
                                  if (source.trim().length > 0) {
                                    setShowSourceDropdown(true);
                                  }
                                }}
                              />
                            </View>
                            {showSourceDropdown && sourceSuggestions.length > 0 && (
                              <View style={styles.autocompleteDropdown}>
                                {sourceSuggestions.map((suggestion, idx) => (
                                  <TouchableOpacity 
                                    key={idx} 
                                    style={styles.autocompleteItem}
                                    onPress={() => selectSourceStation(suggestion)}
                                  >
                                    <MapPin color="#0D9488" size={14} style={{ marginRight: 8 }} />
                                    <Text style={styles.autocompleteText}>{suggestion}</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            )}
                          </View>

                          <View style={[styles.inputGroup, styles.inputGroupDest]}>
                            <Text style={styles.lightInputLabel}>DESTINATION STATION</Text>
                            <View style={styles.lightInputContainer}>
                              <Navigation color={destination ? '#10B981' : '#9CA3AF'} size={16} style={styles.inputIcon} />
                              <TextInput
                                style={styles.lightTextInput}
                                value={destination}
                                onChangeText={handleDestChange}
                                placeholder={loading ? "Scanning ticket..." : "e.g., Majestic"}
                                placeholderTextColor="#9CA3AF"
                                editable={!loading}
                                onBlur={() => setTimeout(() => setShowDestDropdown(false), 250)}
                                onFocus={() => {
                                  if (destination.trim().length > 0) {
                                    setShowDestDropdown(true);
                                  }
                                }}
                              />
                            </View>
                            {showDestDropdown && destSuggestions.length > 0 && (
                              <View style={styles.autocompleteDropdown}>
                                {destSuggestions.map((suggestion, idx) => (
                                  <TouchableOpacity 
                                    key={idx} 
                                    style={styles.autocompleteItem}
                                    onPress={() => selectDestStation(suggestion)}
                                  >
                                    <MapPin color="#0D9488" size={14} style={{ marginRight: 8 }} />
                                    <Text style={styles.autocompleteText}>{suggestion}</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            )}
                          </View>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={[styles.lightRecalculateButton, (!source || !destination) ? styles.lightRecalculateDisabled : null] as any}
                        onPress={triggerManualRecalculate}
                        disabled={!source || !destination || loading}
                      >
                        <RotateCw color="#FFFFFF" size={14} />
                        <Text style={styles.lightRecalculateButtonText}>Recalculate route</Text>
                      </TouchableOpacity>

                      {!source && !destination && !loading && (
                        <View style={styles.lightInfoAlert}>
                          <AlertCircle color="#0D9488" size={14} style={{ marginRight: 6 }} />
                          <Text style={styles.lightInfoAlertText}>
                            Upload ticket or select terminals to begin.
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Route visual results details */}
                {routeInfo && (
                  <View style={styles.resultContainer}>
                    <View style={styles.lightGlassCard}>
                      <View style={styles.routeHeader}>
                        <View>
                          <Text style={styles.lightSectionLabel}>RECOMMENDED TRANSIT ROUTE</Text>
                          <Text style={styles.lightRouteName}>{source} → {destination}</Text>
                        </View>
                        <View style={[styles.lightLineBadge, { backgroundColor: getLineColor(routeInfo.line) }]}>
                          <Text style={styles.lightLineBadgeText}>{routeInfo.line}</Text>
                        </View>
                      </View>

                      <View style={styles.lightRouteVisualizer}>
                        {/* Dynamic Horizontal Line Drawer via SVG */}
                        <Svg width="100%" height="24" viewBox="0 0 300 24" style={{ marginVertical: 10 }}>
                          <Circle cx="15" cy="12" r="6" fill="#7C3AED" />
                          <Line 
                            x1="21" 
                            y1="12" 
                            x2="279" 
                            y2="12" 
                            stroke={getLineColor(routeInfo.line)} 
                            strokeWidth="3.5" 
                            {...({ className: "draw-horizontal-line-anim" } as any)} 
                          />
                          <Circle cx="285" cy="12" r="6" fill="#10B981" />
                        </Svg>

                        <View style={styles.stopsBadgeRow}>
                          <View style={styles.lightStopsBubble}>
                            <Text style={styles.lightStopsBubbleText}>{routeInfo.stops} intermediate stops</Text>
                          </View>
                        </View>

                        {/* Accordion stops dropdown list */}
                        <TouchableOpacity 
                          style={styles.lightAccordionHeader}
                          onPress={() => setShowStationsList(!showStationsList)}
                        >
                          <Text style={styles.lightAccordionTitle}>
                            {showStationsList ? 'Hide detailed stops' : 'View all intermediate stops'}
                          </Text>
                          {showStationsList ? <ChevronUp color="#0D9488" size={16} /> : <ChevronDown color="#0D9488" size={16} />}
                        </TouchableOpacity>

                        {showStationsList && routeInfo.stations_between && (
                          <View style={styles.lightStopsDropdown}>
                            {routeInfo.stations_between.map((station: string, idx: number) => (
                              <View key={idx} style={styles.stopTimelineRow}>
                                <View style={styles.stopDotContainer}>
                                  <View 
                                    style={[
                                      styles.lightStopTimelineDot, 
                                      { 
                                        backgroundColor: getLineColor(routeInfo.line),
                                        borderColor: idx === 0 || idx === routeInfo.stations_between.length - 1 ? '#FFF' : 'transparent',
                                        borderWidth: idx === 0 || idx === routeInfo.stations_between.length - 1 ? 2 : 0,
                                      }
                                    ]} 
                                  />
                                  {idx !== routeInfo.stations_between.length - 1 && (
                                    <View style={styles.lightStopTimelineLine} />
                                  )}
                                </View>
                                <Text style={[
                                  styles.lightStopStationName,
                                  idx === 0 || idx === routeInfo.stations_between.length - 1 ? styles.lightStopStationTerminal : null
                                ]}>
                                  {station}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Image minimal platform strip #6 */}
                    <View style={styles.imageStripContainer}>
                      <Image source={{ uri: PEXELS_IMAGES.trainPlatformMinimal }} style={styles.imageStripImage} resizeMode="cover" />
                      <View style={[styles.imageStripOverlay, { backgroundColor: 'rgba(13, 148, 136, 0.15)' }]} />
                    </View>

                    {/* AI travel guidance parsed Markdown Card */}
                    {guidance && (
                      <View style={[styles.lightGlassCard, styles.lightGuidanceCard]}>
                        <View style={styles.lightGuidanceTitleRow}>
                          <Cpu color="#7C3AED" size={18} />
                          <Text style={[styles.lightGuidanceCardTitle, { color: '#7C3AED' }]}> AI travel guidance</Text>
                        </View>
                        <MarkdownView text={guidance} style={styles.markdownInnerCard} />
                      </View>
                    )}

                    {/* Journey Impact Analytics & Leaf Warning Card */}
                    {(() => {
                      const stopsCount = routeInfo.stops || 5;
                      const distanceKm = stopsCount * 1.5;
                      
                      // Namma Metro calculations
                      const metroCost = 10 + stopsCount * 3;
                      const metroTime = stopsCount * 2;
                      const metroCO2 = Math.round(distanceKm * 15);
                      
                      // Auto Rickshaw calculations
                      const autoCost = 30 + Math.round(distanceKm * 15);
                      const autoTime = Math.round(stopsCount * 2.8);
                      const autoCO2 = Math.round(distanceKm * 120);
                      
                      // Car calculations
                      const carCost = Math.round(distanceKm * 18);
                      const carTime = Math.round(stopsCount * 3.5);
                      const carCO2 = Math.round(distanceKm * 210);

                      const co2Multiplier = (carCO2 / Math.max(1, metroCO2)).toFixed(0);
                      const costMultiplier = (carCost / Math.max(1, metroCost)).toFixed(1);

                      const leafWarningText = `### 🌿 Environmental carbon alert\nCommuting alone in a personal vehicle multiplies your carbon footprint by **${co2Multiplier}x** and costs **${costMultiplier}x more** than riding Namma Metro. Make the green choice today!`;

                      return (
                        <View style={styles.impactWrapper}>
                          <View style={styles.impactTitleRow}>
                            <TrendingUp color="#0D9488" size={18} />
                            <Text style={styles.impactTitle}>Journey Impact Analytics</Text>
                          </View>
                          
                          <View style={[styles.impactGrid, isMobile ? { flexDirection: 'column' } : { flexDirection: 'row' }] as any}>
                            {/* Column 1: Namma Metro (Highlighted Choice) */}
                            <View style={[styles.impactCol, styles.impactColActive]}>
                              <View style={styles.impactColHeader}>
                                <Text style={styles.impactColTitleActive}>Namma Metro</Text>
                                <View style={styles.greenPill}>
                                  <Text style={styles.greenPillText}>RECOMMENDED</Text>
                                </View>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Clock color="#0D9488" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Duration: </Text>
                                <Text style={styles.impactMetricValBold}>{metroTime} mins</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Zap color="#0D9488" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Cost: </Text>
                                <Text style={styles.impactMetricValBold}>₹{metroCost}</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Leaf color="#0D9488" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Carbon: </Text>
                                <Text style={styles.impactMetricValBold}>{metroCO2}g CO2</Text>
                              </View>
                            </View>

                            {/* Column 2: Auto Rickshaw */}
                            <View style={styles.impactCol}>
                              <Text style={styles.impactColTitle}>Auto Rickshaw</Text>
                              <View style={styles.impactMetricRow}>
                                <Clock color="#4B5563" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Duration: </Text>
                                <Text style={styles.impactMetricVal}>{autoTime} mins</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Zap color="#4B5563" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Cost: </Text>
                                <Text style={styles.impactMetricVal}>₹{autoCost}</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Leaf color="#4B5563" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Carbon: </Text>
                                <Text style={styles.impactMetricVal}>{autoCO2}g CO2</Text>
                              </View>
                            </View>

                            {/* Column 3: Personal Car Solo */}
                            <View style={styles.impactCol}>
                              <Text style={styles.impactColTitle}>Personal Car (Solo)</Text>
                              <View style={styles.impactMetricRow}>
                                <Clock color="#EF4444" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Duration: </Text>
                                <Text style={styles.impactMetricValRed}>{carTime} mins</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Zap color="#EF4444" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Cost: </Text>
                                <Text style={styles.impactMetricValRed}>₹{carCost}</Text>
                              </View>
                              <View style={styles.impactMetricRow}>
                                <Leaf color="#EF4444" size={14} style={{ marginRight: 6 }} />
                                <Text style={styles.impactMetricLabel}>Carbon: </Text>
                                <Text style={styles.impactMetricValRed}>{carCO2}g CO2</Text>
                              </View>
                            </View>
                          </View>

                          {/* Environmental Impact Leaf Card */}
                          <View style={styles.impactHighlightCard}>
                            <View style={styles.leafIconWrapper}>
                              <Leaf color="#0D9488" size={20} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <MarkdownView text={leafWarningText} style={styles.markdownLeafCard} />
                            </View>
                          </View>
                        </View>
                      );
                    })()}

                    {/* Telemetry diagnostics display */}
                    {metrics && (
                      <View style={styles.lightMetricsContainer}>
                        <Text style={styles.lightMetricsTitle}>Telemetry & diagnostics</Text>
                        <View style={styles.metricsGrid}>
                          <View style={styles.lightMetricItem}>
                            <Clock color="#0D9488" size={14} />
                            <Text style={styles.lightMetricLabel}>OCR parsing time</Text>
                            <Text style={styles.lightMetricValue}>{metrics.ocr_time_sec ?? '0.000'}s</Text>
                          </View>

                          <View style={styles.lightMetricItem}>
                            <Cpu color="#0D9488" size={14} />
                            <Text style={styles.lightMetricLabel}>Guidance time</Text>
                            <Text style={styles.lightMetricValue}>
                              {metrics.guidance_time_sec != null
                                ? `${metrics.guidance_time_sec}s`
                                : metrics.inference_time_sec != null
                                  ? `${metrics.inference_time_sec}s`
                                  : 'N/A'}
                            </Text>
                          </View>

                          <View style={styles.lightMetricItem}>
                            <RotateCw color="#0D9488" size={14} />
                            <Text style={styles.lightMetricLabel}>Total server latency</Text>
                            <Text style={styles.lightMetricValue}>{metrics.total_duration_sec ?? 'N/A'}s</Text>
                          </View>

                          <View style={styles.lightMetricItem}>
                            <Database color="#0D9488" size={14} />
                            <Text style={styles.lightMetricLabel}>Cache status</Text>
                            <View style={[styles.lightStatusPill, { backgroundColor: cacheHit ? '#CCFBF1' : 'rgba(245, 158, 11, 0.1)' }]}>
                              <Text style={[styles.lightStatusPillText, { color: cacheHit ? '#0D9488' : '#F59E0B' }]}>
                                {metrics.cache_status === 'coalesced' ? 'SHARED RESULT' : cacheHit ? 'CACHE HIT' : 'CACHE MISS'}
                              </Text>
                            </View>
                          </View>
                        </View>

                        <View style={styles.lightMetricsMeta}>
                          <Text style={styles.lightMetaLabel}>
                            Guidance provider: <Text style={styles.lightMetaValue}>{provider.toUpperCase()}</Text>
                          </Text>
                          {fallbackUsed && (
                            <View style={styles.lightFallbackBadge}>
                              <AlertCircle color="#F59E0B" size={10} />
                              <Text style={styles.lightFallbackBadgeText}>
                                {provider === 'deterministic' ? 'Basic route guidance' : 'Local model fallback'}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                )}

                {ocrText ? (
                  <View style={[styles.lightGlassCard, styles.lightOcrDrawer]}>
                    <Text style={styles.lightOcrDrawerTitle}>Extracted raw ticket text</Text>
                    <ScrollView style={styles.lightOcrTextWrapper} nestedScrollEnabled={true}>
                      <Text style={styles.lightOcrText}>{ocrText}</Text>
                    </ScrollView>
                  </View>
                ) : null}
              </View>
            )}

            {/* =========================================================
                TAB 2: SCHEDULES
                ========================================================= */}
            {activeTab === 'timings' && (
              <View style={styles.tabContentWrapper}>
                {!routeInfo ? (
                  <View style={styles.lightBlankGateCard}>
                    <Clock color="#0D9488" size={48} style={styles.blankGateIcon} />
                    <Text style={styles.lightBlankGateTitle}>Timings schedule locked</Text>
                    <Text style={styles.lightBlankGateDesc}>
                      Journey details required. Please snap a ticket or select stations in the Planner tab to unlock live depart timelines.
                    </Text>
                    <TouchableOpacity 
                      style={styles.lightBlankGateButton}
                      onPress={() => setActiveTab('planner')}
                    >
                      <Compass color="#FFFFFF" size={14} />
                      <Text style={styles.lightBlankGateButtonText}>Open Route Planner</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.activeTabContainer}>
                    {/* Ambient Banner strip Tokyo commuters */}
                    <View style={styles.schedulesBanner}>
                      <Image source={{ uri: PEXELS_IMAGES.tokyoCommuters }} style={styles.schedulesBannerBg} resizeMode="cover" />
                      <View style={styles.schedulesBannerOverlay} />
                      <View style={styles.schedulesBannerContent}>
                        <View style={styles.bannerBadgePulseRow}>
                          <View style={[styles.lightPulseIndicatorDot, { backgroundColor: '#10B981' }]} />
                          <Text style={styles.schedulesBannerBadgeText}>Live departures</Text>
                        </View>
                        <Text style={styles.schedulesBannerTitle}>Active Platform Departures</Text>
                      </View>
                    </View>

                    {/* Clock Card panel */}
                    <View style={[styles.lightTimingClockPanel, { backgroundImage: 'linear-gradient(135deg, #0D9488 0%, #065F46 100%)', backgroundColor: '#0D9488' } as any]}>
                      <View style={styles.lightTimingClockLabelContainer}>
                        <View style={[styles.lightPulseIndicatorDot, { backgroundColor: '#FFFFFF' }]} />
                        <Text style={[styles.lightTimingClockLabelText, { color: '#FFFFFF' }]}>LOCAL SYSTEM CLOCK</Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={[styles.lightTimingClockTimeText, { color: '#FFFFFF' }]} className="monospace-clock">
                          {systemTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}:
                        </Text>
                        <Text style={[styles.lightTimingClockTimeText, { color: '#FFFFFF' }]} className="digit-flip monospace-clock">
                          {systemTime.getSeconds().toString().padStart(2, '0')}
                        </Text>
                      </View>
                      <Text style={[styles.lightTimingClockRouteText, { color: '#CCFBF1' }]}>
                        Departing from {source}
                      </Text>
                    </View>

                    {/* Departures grid */}
                    <Text style={styles.lightSectionHeadingSmall}>Dynamic departure queue</Text>
                    
                    <View style={[styles.upcomingDeparturesGrid, isMobile && { flexDirection: 'column' }]}>
                      {getUpcomingDepartures(systemTime).map((dep, idx) => {
                        const isNext = idx === 0;
                        const depSecs = dep.totalMinutes * 60;
                        const curTotalSecs = systemTime.getHours() * 3600 + systemTime.getMinutes() * 60 + systemTime.getSeconds();
                        const diffSecs = depSecs - curTotalSecs;
                        // Calculate % remaining of 6 minutes (360 seconds)
                        const percentRemaining = Math.max(0, Math.min(100, (diffSecs / 360) * 100));

                        return (
                          <View 
                            key={idx} 
                            style={[
                              styles.lightDepartureTimingCard, 
                              isNext ? [styles.lightNextDepartureTimingCard, { borderColor: '#0D9488', borderWidth: 2 }] : null,
                              isMobile && { minWidth: '100%', flex: undefined }
                            ] as any}
                          >
                            {isNext && (
                              <View style={[styles.lightTimingCardBadge, { backgroundColor: '#CCFBF1' }]} className="pulse-ring-immediate">
                                <Text style={[styles.lightTimingCardBadgeText, { color: '#0D9488' }]}>IMMEDIATE</Text>
                              </View>
                            )}
                            <Text style={styles.lightTimingCardTrainNum}>Train #{400 + idx + 1}</Text>
                            
                            <View style={styles.timingTimeRow}>
                              <Clock color={isNext ? '#0D9488' : '#6B7280'} size={16} />
                              <Text style={styles.lightTimingCardTime}>
                                {formatTimeStr(dep.hour, dep.minute)} {dep.isTomorrow ? '(Tomorrow)' : 'PM'}
                              </Text>
                            </View>
                            
                            <View style={styles.lightCountdownRow}>
                              <Text style={styles.lightCountdownLabel}>COUNTDOWN</Text>
                              <Text style={[styles.lightCountdownValue, isNext ? { color: '#F97316' } : null]} className="monospace-clock">
                                {formatCountdown(dep.totalMinutes, dep.isTomorrow)}
                              </Text>
                            </View>

                            {/* Draining Progress Bar */}
                            <View style={styles.drainBarContainer}>
                              <View 
                                className="countdown-progress-fill" 
                                style={[
                                  styles.drainBarInner, 
                                  { 
                                    width: `${percentRemaining}%`,
                                    backgroundImage: 'linear-gradient(90deg, #0D9488, #F59E0B)',
                                    backgroundColor: '#0D9488'
                                  } as any
                                ]} 
                              />
                            </View>

                            <View style={styles.lightCardTravelMeta}>
                              <Text style={styles.lightCardTravelMetaText}>
                                Transit: {routeInfo.stops * 2} mins | {routeInfo.stops} stops
                              </Text>
                              <Text style={styles.lightCardArrivalEstimate}>
                                Est. Arrival: {formatTimeStr((dep.hour + Math.floor((dep.minute + routeInfo.stops * 2) / 60)) % 24, (dep.minute + routeInfo.stops * 2) % 60)} PM
                              </Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    {/* Image strip #7 */}
                    <View style={styles.schedulesStripContainer}>
                      <Image source={{ uri: PEXELS_IMAGES.metroTrainStation }} style={styles.schedulesStripImage} resizeMode="cover" />
                      <View style={[styles.schedulesStripOverlay, { backgroundColor: 'rgba(245, 158, 11, 0.1)' }]} />
                      <Text style={styles.schedulesStripCaption}>Dynamic journey timeline</Text>
                    </View>

                    {/* Simulated vertical ETA Timelines */}
                    <View style={styles.lightGlassCard}>
                      <Text style={styles.lightCardTitle}>Dynamic journey timeline (Next departure)</Text>
                      <Text style={styles.lightCardDescription}>
                        Estimated time of arrival (ETA) at each station along your path.
                      </Text>

                      <View style={styles.stopDetailsTimeline}>
                        {routeInfo.stations_between && (() => {
                          const firstDep = getUpcomingDepartures(systemTime)[0];
                          return routeInfo.stations_between.map((station: string, idx: number) => {
                            const totalMins = firstDep.totalMinutes + (idx * 2);
                            const estH = Math.floor(totalMins / 60) % 24;
                            const estM = totalMins % 60;
                            const isFirst = idx === 0;
                            const isLast = idx === routeInfo.stations_between.length - 1;
                            
                            return (
                              <View key={idx} style={styles.timelineItineraryRow}>
                                <View style={styles.timelineItineraryDotColumn}>
                                  <View 
                                    className="itinerary-dot-anim"
                                    style={[
                                      styles.lightItineraryDot, 
                                      { 
                                        backgroundColor: getLineColor(routeInfo.line),
                                        borderColor: isFirst || isLast ? '#FFF' : 'transparent',
                                        borderWidth: isFirst || isLast ? 1.5 : 0,
                                        animationDelay: `${idx * 80}ms`
                                      } as any
                                    ]} 
                                  />
                                  {idx !== routeInfo.stations_between.length - 1 && (
                                    <View style={styles.lightItineraryLine} />
                                  )}
                                </View>
                                
                                <View style={styles.itineraryTextRow}>
                                  <Text style={[
                                      styles.lightItineraryStationName,
                                      isFirst || isLast ? styles.lightItineraryStationTerminal : null
                                    ]}>
                                    {station}
                                  </Text>
                                  <Text style={styles.lightItineraryStationTime} className="monospace-clock">
                                    {isFirst ? 'DEP' : 'ARR'} {formatTimeStr(estH, estM)} PM
                                  </Text>
                                </View>
                              </View>
                            );
                          });
                        })()}
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* =========================================================
                TAB 3: CROWD CONTROL
                ========================================================= */}
            {activeTab === 'rush' && (
              <View style={styles.tabContentWrapper}>
                {!routeInfo ? (
                  <View style={styles.lightBlankGateCard}>
                    <Users color="#0D9488" size={48} style={styles.blankGateIcon} />
                    <Text style={styles.lightBlankGateTitle}>Rush analytics locked</Text>
                    <Text style={styles.lightBlankGateDesc}>
                      Journey details required. Please snap a ticket or select stations in the Planner tab to unlock live platform crowd analytics.
                    </Text>
                    <TouchableOpacity 
                      style={styles.lightBlankGateButton}
                      onPress={() => setActiveTab('planner')}
                    >
                      <Compass color="#FFFFFF" size={14} />
                      <Text style={styles.lightBlankGateButtonText}>Open Route Planner</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.activeTabContainer}>
                    
                    {/* Platform density hero banner Image #4 */}
                    <View style={styles.crowdHeroCard}>
                      <Image source={{ uri: PEXELS_IMAGES.beijingSubwayCrowd }} style={styles.crowdHeroCardBg} resizeMode="cover" />
                      <View style={[styles.crowdHeroCardOverlay, { backgroundColor: 'rgba(10, 10, 20, 0.6)' }]} />
                      <View style={styles.crowdHeroCardContent}>
                        <Text style={styles.crowdHeroCardLabel}>PLATFORM DENSITY TELEMETRY</Text>
                        <Text style={styles.crowdHeroCardTitle}>{systemTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Peak Rush Active</Text>
                      </View>
                    </View>

                    {/* Congestion Status Split Card */}
                    <View style={[styles.lightGlassCard, styles.congestSplitCard, isMobile && { flexDirection: 'column' }] as any}>
                      {/* Left: Congestion details Markdown parsed */}
                      <View style={{ flex: 1.2, paddingRight: isMobile ? 0 : 16 }}>
                        <Text style={[styles.peakAlertHeading, { color: rush.theme }]}>Peak rush active</Text>
                        <MarkdownView text={rush.desc} style={styles.markdownInnerCard} />
                        
                        <View style={[styles.infoBannerContainer, { backgroundColor: '#CCFBF1' }]}>
                          <Info color="#0D9488" size={16} style={{ marginRight: 8 }} />
                          <Text style={[styles.infoBannerText, { color: '#0D9488' }]}>
                            Trains operating at premium high-frequency 4.5-minute intervals.
                          </Text>
                        </View>
                      </View>

                      {/* Right: SVG Dashoffset Donut ring percentage */}
                      <View style={[styles.donutSection, isMobile && { marginTop: 24 }]}>
                        <View style={styles.donutWrapper}>
                          <Svg width="90" height="90" viewBox="0 0 90 90">
                            <Circle cx="45" cy="45" r="38" stroke="#E5E7EB" strokeWidth="6.5" fill="transparent" />
                            <Circle 
                              cx="45" 
                              cy="45" 
                              r="38" 
                              stroke={rush.theme} 
                              strokeWidth="6.5" 
                              fill="transparent" 
                              strokeDasharray="238.64" 
                              strokeDashoffset={animateChart ? 238.64 - (238.64 * rush.percentage) / 100 : 238.64}
                              strokeLinecap="round"
                              transform="rotate(-90 45 45)"
                              {...({ className: "donut-ring-anim" } as any)}
                            />
                          </Svg>
                          <View style={styles.donutTextContainer}>
                            <Text style={[styles.donutPercentText, { color: rush.theme }]}>{rush.percentage}%</Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    {/* Carriage Occupancy Heatmap */}
                    <View style={styles.lightGlassCard}>
                      <Text style={styles.lightCardTitle}>Carriage occupancy heatmap</Text>
                      <Text style={styles.lightCardDescription}>
                        Real-time carriage loading telemetry. Hover or tap to expand detailed coaches stats.
                      </Text>
                      
                      <View style={[styles.lightTrainCoachRow, isMobile && { overflowX: 'auto' } as any]}>
                        {[
                          { coach: 'C1', pct: 24 },
                          { coach: 'C2', pct: 48 },
                          { coach: 'C3', pct: 88 },
                          { coach: 'C4', pct: 91 },
                          { coach: 'C5', pct: 62 },
                          { coach: 'C6', pct: 30 }
                        ].map((c, idx) => {
                          const getCoachColor = (pct: number) => {
                            if (pct < 40) return '#10B981'; // Green
                            if (pct < 70) return '#F59E0B'; // Amber
                            if (pct < 85) return '#F97316'; // Coral
                            return '#EF4444'; // Red
                          };

                          return (
                            <View 
                              key={idx} 
                              className="hover-coach" 
                              style={[
                                styles.lightCoachCarriage, 
                                { 
                                  backgroundColor: '#F8FAFC',
                                  borderRightWidth: idx === 5 ? 0 : 1,
                                }
                              ]}
                            >
                              <Text style={styles.coachNumLabel}>{c.coach}</Text>
                              
                              {/* Animate heatmap coach bar width */}
                              <View style={styles.coachMiniProgressBg}>
                                <View 
                                  className="heatmap-coach-fill"
                                  style={[
                                    styles.coachMiniProgressFill,
                                    { 
                                      backgroundColor: getCoachColor(c.pct),
                                      width: animateHeatmap ? `${c.pct}%` : '0%'
                                    }
                                  ]} 
                                />
                              </View>
                              
                              <Text style={[styles.coachPctLabel, { color: getCoachColor(c.pct) }]}>{c.pct}%</Text>
                            </View>
                          );
                        })}
                      </View>

                      <View style={styles.lightCoachIndicatorLegends}>
                        <View style={styles.lightLegendItem}>
                          <View style={[styles.lightLegendColorBox, { backgroundColor: '#10B981' }]} />
                          <Text style={styles.lightLegendLabelText}>Low (&lt;40%)</Text>
                        </View>
                        <View style={styles.lightLegendItem}>
                          <View style={[styles.lightLegendColorBox, { backgroundColor: '#F59E0B' }]} />
                          <Text style={styles.lightLegendLabelText}>Mod (40–70%)</Text>
                        </View>
                        <View style={styles.lightLegendItem}>
                          <View style={[styles.lightLegendColorBox, { backgroundColor: '#F97316' }]} />
                          <Text style={styles.lightLegendLabelText}>Coral (70–85%)</Text>
                        </View>
                        <View style={styles.lightLegendItem}>
                          <View style={[styles.lightLegendColorBox, { backgroundColor: '#EF4444' }]} />
                          <Text style={styles.lightLegendLabelText}>High (&gt;85%)</Text>
                        </View>
                      </View>
                    </View>

                    {/* Platform Boarding Advice Split Row with float image #5 */}
                    <View style={[styles.adviceSplitLayout, isMobile && { flexDirection: 'column' }]}>
                      <View style={{ flex: 1 }}>
                        <View style={[styles.lightGlassCard, { borderLeftWidth: 4, borderLeftColor: '#0D9488' }]}>
                          <MarkdownView text={adviceText} />
                        </View>
                      </View>

                      {!isMobile && (
                        <Image 
                          source={{ uri: PEXELS_IMAGES.businessmanBoarding }} 
                          style={styles.businessmanAdviceImage}
                          resizeMode="cover"
                        />
                      )}
                    </View>

                    {/* 24 Hour Congestion Profile Bar Chart */}
                    <View style={styles.lightGlassCard}>
                      <Text style={styles.lightCardTitle}>Daily congestion profile</Text>
                      <Text style={styles.lightCardDescription}>
                        Average passenger occupancy curves. Hover to query specific hours.
                      </Text>

                      <View style={styles.chartLegendRow}>
                        <View style={styles.chartLegendItem}>
                          <View style={[styles.chartLegendColor, { backgroundColor: '#0D9488' }]} />
                          <Text style={styles.chartLegendText}>Current hour (Now)</Text>
                        </View>
                        <View style={styles.chartLegendItem}>
                          <View style={[styles.chartLegendColor, { backgroundColor: '#F97316' }]} />
                          <Text style={styles.chartLegendText}>Peak rushes</Text>
                        </View>
                        <View style={styles.chartLegendItem}>
                          <View style={[styles.chartLegendColor, { backgroundColor: '#E5E7EB' }]} />
                          <Text style={styles.chartLegendText}>Standard timeline</Text>
                        </View>
                      </View>

                      {/* Main Chart Outer Frame */}
                      <View style={styles.chartWrapperContainer}>
                        {/* Y-Axis Labels */}
                        <View style={styles.chartYAxis}>
                          <Text style={styles.chartYLabel}>High</Text>
                          <Text style={styles.chartYLabel}>Mod</Text>
                          <Text style={styles.chartYLabel}>Low</Text>
                        </View>
                        
                        {/* Chart grid */}
                        <View style={styles.chartAreaGrid}>
                          {[
                            { h: '6a', val: 12 },
                            { h: '7a', val: 40 },
                            { h: '8a', val: 82, peak: true },
                            { h: '9a', val: 95, peak: true },
                            { h: '10a', val: 78, peak: true },
                            { h: '11a', val: 45 },
                            { h: '12p', val: 32 },
                            { h: '1p', val: 28 },
                            { h: '2p', val: 30 },
                            { h: '3p', val: 35 },
                            { h: '4p', val: 52 },
                            { h: '5p', val: 75, peak: true },
                            { h: '6p', val: 96, peak: true },
                            { h: '7p', val: 90, peak: true },
                            { h: '8p', val: 70, peak: true },
                            { h: '9p', val: 38 },
                            { h: '10p', val: 18 },
                            { h: '11p', val: 8 }
                          ].map((item, idx) => {
                            const curHr = systemTime.getHours();
                            const ampm = curHr >= 12 ? 'p' : 'a';
                            const formattedHr = (curHr % 12 === 0 ? 12 : curHr % 12) + ampm;
                            const isNow = formattedHr.toLowerCase() === item.h.toLowerCase();

                            const getBarColor = () => {
                              if (isNow) return '#0D9488';
                              if (item.peak) return '#F97316';
                              return '#E5E7EB';
                            };

                            return (
                              <View key={idx} style={styles.lightChartColumnWrapper}>
                                <View style={[styles.lightChartBarBackground, isMobile && { width: 8, borderRadius: 2 }]}>
                                  <View 
                                    className="hour-bar-fill" 
                                    style={[
                                      styles.lightChartBarFill, 
                                      { 
                                        height: animateChart ? `${item.val}%` : '0%', 
                                        backgroundColor: getBarColor()
                                      }
                                    ]} 
                                  />
                                </View>
                                <Text style={[styles.lightChartTimeLabel, isNow ? { color: '#0D9488' } : null, isMobile && { fontSize: 7 }]}>
                                  {item.h}
                                </Text>
                                {isNow && (
                                  <View style={styles.lightNowMarkerBadge}>
                                    <Text style={styles.lightNowMarkerText}>NOW</Text>
                                  </View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </View>

      {/* =========================================================
          MOBILE FIXED BOTTOM TAB BAR (Hidden on desktop)
          ========================================================= */}
      {isMobile && (
        <View style={[
          styles.lightBottomTabBar,
          Platform.OS === 'web' && {
            width: '92%',
            left: '4%',
            right: '4%',
            transform: 'none',
            borderRadius: 24,
            bottom: 12,
            backgroundColor: 'rgba(255, 255, 255, 0.85)',
          } as any
        ] as any}>
          <TouchableOpacity 
            style={[styles.lightTabItem, activeTab === 'planner' ? styles.lightTabItemActive : null] as any}
            onPress={() => setActiveTab('planner')}
          >
            <Compass color={activeTab === 'planner' ? '#0D9488' : '#6B7280'} size={20} />
            <Text style={[styles.lightTabLabel, activeTab === 'planner' ? styles.lightTabLabelActive : null] as any}>Planner</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.lightTabItem, activeTab === 'timings' ? styles.lightTabItemActive : null] as any}
            onPress={() => setActiveTab('timings')}
          >
            <Clock color={activeTab === 'timings' ? '#0D9488' : '#6B7280'} size={20} />
            <Text style={[styles.lightTabLabel, activeTab === 'timings' ? styles.lightTabLabelActive : null] as any}>Schedules</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={[styles.lightTabItem, activeTab === 'rush' ? styles.lightTabItemActive : null] as any}
            onPress={() => setActiveTab('rush')}
          >
            <Users color={activeTab === 'rush' ? '#0D9488' : '#6B7280'} size={20} />
            <Text style={[styles.lightTabLabel, activeTab === 'rush' ? styles.lightTabLabelActive : null] as any}>Crowd control</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Global & Containers
  lightContainer: {
    flex: 1,
    backgroundColor: '#F8FAF9',
  },
  lightAppContainer: {
    flex: 1,
    backgroundColor: '#F8FAF9',
    position: 'relative',
    height: Platform.OS === 'web' ? '100vh' as any : '100%',
  },
  appHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    height: 72,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    zIndex: 999,
  },
  appShellBody: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#F8FAF9',
  },
  desktopSidebar: {
    width: 220,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: '#E5E7EB',
    paddingVertical: 24,
    paddingHorizontal: 16,
    gap: 8,
  },
  sidebarHeader: {
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  sidebarHeaderLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9CA3AF',
    letterSpacing: 1.5,
  },
  sidebarTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 12,
    height: 48,
  },
  sidebarTabActive: {
    backgroundColor: '#CCFBF1',
  },
  sidebarTabLabel: {
    color: '#4B5563',
    fontWeight: '600',
    fontSize: 14,
  },
  sidebarTabLabelActive: {
    color: '#0D9488',
    fontWeight: '700',
  },
  dashboardContainer: {
    flex: 1,
    backgroundColor: '#F8FAF9',
  },
  dashboardScrollContent: {
    padding: clampPadding(16, 40),
    alignSelf: 'center',
    maxWidth: 960,
    width: '100%',
  },
  appViewMaxContainer: {
    width: '100%',
    gap: 24,
  },
  tabContentWrapper: {
    width: '100%',
    gap: 24,
  },
  appHeroBannerContainer: {
    height: 180,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 8,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  appHeroBannerImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  appHeroBannerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(13, 148, 136, 0.2)', // 20% teal tint
  },
  appHeroBannerTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 28,
    zIndex: 10,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },

  // LANDING PAGE STYLING
  landingScrollContent: {
    paddingHorizontal: 24,
    maxWidth: 1280,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 120,
  },
  landingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 24,
    height: 80,
    width: '100%',
    zIndex: 999,
  },
  landingHeaderScrolled: {
    position: Platform.OS === 'web' ? 'fixed' : 'relative',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(248, 250, 249, 0.85)',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: 24,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 10,
  },
  lightLogoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
  },
  logoIcon: {
    marginRight: 8,
  },
  lightLogoText: {
    color: '#111827',
    fontWeight: '800',
    fontSize: 15,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    letterSpacing: -0.5,
  },
  lightOnlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#CCFBF1', // Teal light
    borderColor: '#E5E7EB',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  lightOnlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  lightOnlineText: {
    color: '#0D9488',
    fontSize: 11,
    fontWeight: '600',
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  lightOnlineBadgeCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.06)',
    borderColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 16,
  },
  lightOnlineTextCompact: {
    color: '#10B981',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  heroGrid: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    alignItems: 'center',
    gap: 48,
    paddingTop: Platform.OS === 'web' ? 40 : 20,
    paddingBottom: 80,
  },
  heroLeft: {
    flex: Platform.OS === 'web' ? 1.1 : undefined,
    alignItems: 'flex-start',
    width: '100%',
  },
  heroRight: {
    flex: Platform.OS === 'web' ? 0.9 : undefined,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    position: 'relative',
  },
  heroBlob: {
    position: 'absolute',
    width: '130%',
    height: '130%',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  heroBlobCircle: {
    width: '80%',
    height: '80%',
    borderRadius: 200,
    backgroundColor: '#0D9488',
    opacity: 0.06,
  },
  heroImgContainer: {
    width: '100%',
    aspectRatio: 1.1,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    position: 'relative',
    zIndex: 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
    elevation: 4,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0D9488',
    opacity: 0.05,
  },
  heroMainTitle: {
    color: '#111827',
    fontSize: Platform.OS === 'web' ? 'clamp(52px, 9vw, 120px)' as any : 52,
    fontWeight: '800',
    lineHeight: Platform.OS === 'web' ? 0.92 as any : 54,
    letterSpacing: -2,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    marginBottom: 20,
  },
  heroSubTitle: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 28,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
    marginBottom: 32,
    maxWidth: 540,
  },
  lightCtaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 16,
    paddingHorizontal: 36,
    borderRadius: 100,
    gap: 10,
    shadowColor: '#0D9488',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  lightCtaText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 17,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#111827', // Dark slab
    borderRadius: 20,
    paddingVertical: 40,
    paddingHorizontal: 32,
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 80,
    width: '100%',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '800',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    marginBottom: 6,
  },
  statNumberAccent: {
    color: '#F59E0B', // Amber accent
  },
  statLabel: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '500',
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  advantagesSection: {
    marginBottom: 80,
  },
  sectionHeading: {
    color: '#111827',
    fontSize: Platform.OS === 'web' ? 'clamp(28px, 5vw, 52px)' as any : 36,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -1,
    marginBottom: 12,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  sectionSubtitle: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 28,
    textAlign: 'center',
    marginBottom: 48,
    maxWidth: 580,
    alignSelf: 'center',
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  advGridRedesign: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
    marginTop: 20,
  },
  lightAdvCardRedesign: {
    flex: Platform.OS === 'web' ? 1 : undefined,
    minWidth: Platform.OS === 'web' ? 240 : '100%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    padding: 28,
    gap: 16,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.01,
    shadowRadius: 8,
    elevation: 1,
  },
  lightAdvIconBoxRedesign: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightAdvCardTitleRedesign: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightAdvCardDescRedesign: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 22,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  cardThumbnailInset: {
    width: 50,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.5)',
  },
  cardLiveClockMockup: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardClockMockupText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F59E0B',
    fontFamily: 'monospace',
  },
  cardClockMockupPulse: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
  },
  cardCoachMockupRow: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 6,
    borderRadius: 8,
  },
  cardCoachMockupBox: {
    width: 14,
    height: 10,
    borderRadius: 2,
  },
  fullBleedSection: {
    width: '100%',
    height: 400,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 80,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
  },
  fullBleedBgImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  fullBleedOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 10, 20, 0.5)', // Dark overlay
  },
  fullBleedContent: {
    position: 'relative',
    zIndex: 10,
    alignItems: 'center',
    paddingHorizontal: 24,
    maxWidth: 700,
  },
  fullBleedTealPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    marginBottom: 16,
  },
  fullBleedTealPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  fullBleedHeadline: {
    color: '#FFFFFF',
    fontSize: Platform.OS === 'web' ? 'clamp(28px, 5vw, 52px)' as any : 36,
    fontWeight: '800',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    textAlign: 'center',
    letterSpacing: -1,
    marginBottom: 16,
  },
  fullBleedSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 16,
    lineHeight: 24,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
    textAlign: 'center',
  },
  plannerPreviewSection: {
    flexDirection: 'row',
    gap: 48,
    alignItems: 'center',
    marginBottom: 80,
    width: '100%',
  },
  plannerPreviewLeft: {
    flex: 1,
    alignItems: 'flex-start',
  },
  plannerPreviewRight: {
    flex: 1,
    alignItems: 'center',
  },
  sectionHeadingLeft: {
    color: '#111827',
    fontSize: Platform.OS === 'web' ? 'clamp(28px, 5vw, 52px)' as any : 32,
    fontWeight: '800',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    letterSpacing: -0.8,
    marginBottom: 12,
  },
  sectionSubtitleLeft: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 28,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
    marginBottom: 24,
  },
  plannerFeaturesList: {
    gap: 12,
    marginBottom: 20,
  },
  plannerFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  plannerFeatureDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0D9488',
  },
  plannerFeatureText: {
    color: '#4B5563',
    fontSize: 14,
    fontWeight: '500',
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  previewImageCardContainer: {
    width: '100%',
    aspectRatio: 1.25,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
  },
  previewImageCard: {
    width: '100%',
    height: '100%',
  },
  previewImageOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(17, 24, 39, 0.1)',
  },
  previewFloatingConsoleCard: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  consoleCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  consoleCardDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#0D9488',
  },
  consoleCardTitle: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0D9488',
    letterSpacing: 0.5,
  },
  consoleCardBody: {
    gap: 2,
  },
  consoleCardText: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  consoleCardSubtext: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '500',
  },
  crowdControlPromoSection: {
    flexDirection: 'row',
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FFEDD5',
    borderRadius: 24,
    padding: 40,
    gap: 48,
    alignItems: 'center',
    marginBottom: 80,
    width: '100%',
  },
  crowdControlPromoLeft: {
    flex: 1.1,
    alignItems: 'flex-start',
  },
  crowdControlPromoRight: {
    flex: 0.9,
    aspectRatio: 1.1,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#FFEDD5',
  },
  coralAlertBadge: {
    backgroundColor: 'rgba(249, 115, 22, 0.06)',
    borderColor: 'rgba(249, 115, 22, 0.15)',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  coralAlertBadgeText: {
    color: '#F97316',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  densitySampleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FFEDD5',
    padding: 20,
    width: '100%',
    shadowColor: '#F97316',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
  },
  densitySampleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    width: '100%',
  },
  densitySampleTitle: {
    fontSize: 9,
    color: '#9CA3AF',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  densitySamplePercent: {
    color: '#F97316',
    fontSize: 11,
    fontWeight: '700',
  },
  densitySampleDesc: {
    color: '#4B5563',
    fontSize: 13,
    lineHeight: 20,
  },
  crowdPromoImage: {
    width: '100%',
    height: '100%',
  },
  crowdPromoOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(249, 115, 22, 0.05)',
  },
  footerPromoSection: {
    width: '100%',
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    paddingVertical: 80,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.05,
    shadowRadius: 20,
  },
  footerPromoBgImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  footerPromoBgOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(250, 250, 248, 0.9)',
  },
  footerPromoContent: {
    position: 'relative',
    zIndex: 10,
    alignItems: 'center',
    maxWidth: 700,
  },
  footerPromoHeadline: {
    color: '#111827',
    fontSize: Platform.OS === 'web' ? 'clamp(28px, 5vw, 52px)' as any : 32,
    fontWeight: '800',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
    textAlign: 'center',
    letterSpacing: -1,
    marginBottom: 16,
  },
  footerPromoSubtitle: {
    color: '#4B5563',
    fontSize: 16,
    lineHeight: 26,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
    textAlign: 'center',
    marginBottom: 32,
  },
  lightFooterCopyrightRedesign: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 40,
    textAlign: 'center',
  },

  // BACK BUTTON IN DASHBOARD
  lightExitAppButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  lightExitAppButtonText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '600',
  },

  // GRID PLANNER & LAYOUTS
  tabContentArea: {
    width: '100%',
  },
  gridContainer: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    flexWrap: 'wrap',
    gap: 24,
    marginBottom: 24,
  },
  leftColumn: {
    flex: Platform.OS === 'web' ? 1 : undefined,
    minWidth: Platform.OS === 'web' ? 320 : '100%',
  },
  rightColumn: {
    flex: Platform.OS === 'web' ? 1 : undefined,
    minWidth: Platform.OS === 'web' ? 320 : '100%',
  },
  lightGlassCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20, // Radius 20px
    padding: 24,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 2,
  },
  terminalContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 10,
  },
  connectionLineContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 120,
  },
  inputsWrapper: {
    flex: 1,
    gap: 16,
  },
  inputGroup: {
    gap: 6,
  },
  lightInputLabel: {
    color: '#0D9488', // Teal primary section labels
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
  },
  lightInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
  },
  inputIcon: {
    marginRight: 10,
  },
  lightTextInput: {
    flex: 1,
    color: '#111827',
    fontSize: 14,
    fontWeight: '500',
  },
  lightRecalculateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 12,
    borderRadius: 30,
    marginTop: 20,
    gap: 8,
    minHeight: 44, // 44px touch target
  },
  lightRecalculateDisabled: {
    opacity: 0.5,
  },
  lightRecalculateButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  lightInfoAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(13, 148, 136, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(13, 148, 136, 0.15)',
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
  },
  lightInfoAlertText: {
    color: '#0D9488',
    fontSize: 12,
    fontWeight: '600',
  },

  // ROUTE PLANNER RESULTS
  resultContainer: {
    width: '100%',
    gap: 24,
  },
  routeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  lightRouteVisualizer: {
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 20,
  },
  stopsBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 12,
  },
  stopTimelineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
  },
  stopDotContainer: {
    alignItems: 'center',
    width: 24,
    height: '100%',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },

  // TRAIN TIMINGS DYNAMIC ITINERARIES
  activeTabContainer: {
    width: '100%',
    gap: 24,
  },
  upcomingDeparturesGrid: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 12,
  },
  timingTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  stopDetailsTimeline: {
    marginTop: 10,
    paddingLeft: 10,
  },
  timelineItineraryRow: {
    flexDirection: 'row',
    height: 48,
  },
  timelineItineraryDotColumn: {
    alignItems: 'center',
    width: 20,
    height: '100%',
  },
  itineraryTextRow: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 16,
  },

  // SCHEDULE TIMINGS PROGRESS BAR & CARDS
  lightDepartureTimingCard: {
    flex: Platform.OS === 'web' ? 1 : undefined,
    minWidth: Platform.OS === 'web' ? 220 : '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 20,
    position: 'relative',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.01,
    shadowRadius: 6,
    elevation: 1,
  },
  lightNextDepartureTimingCard: {
    borderColor: '#0D9488',
  },
  lightTimingCardBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 100,
  },
  lightTimingCardBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
  lightTimingCardTrainNum: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 10,
  },
  lightTimingCardTime: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
  },
  lightCountdownRow: {
    backgroundColor: '#F8FAF9',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
    marginBottom: 14,
  },
  lightCountdownLabel: {
    color: '#4B5563',
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  lightCountdownValue: {
    color: '#F59E0B', // Amber countdowns
    fontSize: 15,
    fontWeight: '700',
  },
  drainBarContainer: {
    height: 3,
    backgroundColor: '#E5E7EB',
    borderRadius: 100,
    overflow: 'hidden',
    marginBottom: 14,
  },
  drainBarInner: {
    height: '100%',
    borderRadius: 100,
  },
  lightCardTravelMeta: {
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    paddingTop: 10,
    gap: 4,
  },
  lightCardTravelMetaText: {
    color: '#4B5563',
    fontSize: 11,
  },
  lightCardArrivalEstimate: {
    color: '#111827',
    fontSize: 11,
    fontWeight: '600',
  },

  // ITINERARY TIMELINES
  lightItineraryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    zIndex: 2,
    marginTop: 5,
  },
  lightItineraryLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E5E7EB',
  },
  lightItineraryStationName: {
    color: '#4B5563',
    fontSize: 13,
  },
  lightItineraryStationTerminal: {
    color: '#111827',
    fontWeight: '700',
  },
  lightItineraryStationTime: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '600',
  },

  // RUSH DENSITIES
  infoBannerContainer: {
    flexDirection: 'row',
    borderRadius: 12, // radius 12px
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  infoBannerText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  lightTrainCoachRow: {
    flexDirection: 'row',
    height: 60,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
    marginTop: 10,
  },
  lightCoachCarriage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderColor: '#E5E7EB',
    gap: 2,
    paddingVertical: 4,
  },
  coachNumLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#4B5563',
  },
  coachMiniProgressBg: {
    width: '70%',
    height: 4,
    backgroundColor: '#E5E7EB',
    borderRadius: 100,
    overflow: 'hidden',
  },
  coachMiniProgressFill: {
    height: '100%',
    borderRadius: 100,
  },
  coachPctLabel: {
    fontSize: 9,
    fontWeight: '700',
  },
  lightCoachIndicatorLegends: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
  },
  lightLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lightLegendColorBox: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  lightLegendLabelText: {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: '600',
  },
  lightRushAdviceCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
  },

  // PEAK GRAPH
  chartWrapperContainer: {
    flexDirection: 'row',
    height: 160,
    paddingTop: 10,
    width: '100%',
    alignItems: 'stretch',
    gap: 12,
  },
  chartYAxis: {
    justifyContent: 'space-between',
    paddingVertical: 14,
    alignItems: 'flex-end',
    width: 32,
  },
  chartYLabel: {
    color: '#9CA3AF',
    fontSize: 9,
    fontWeight: '700',
  },
  chartAreaGrid: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderBottomWidth: 1.5,
    borderBottomColor: '#E5E7EB',
    height: '100%',
    paddingBottom: 20,
  },
  lightChartColumnWrapper: {
    flex: 1,
    alignItems: 'center',
    position: 'relative',
    height: '100%',
    justifyContent: 'flex-end',
  },
  lightChartBarBackground: {
    width: Platform.OS === 'web' ? 22 : 8,
    height: '75%',
    backgroundColor: '#F8FAF9',
    borderRadius: 4,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  lightChartBarFill: {
    width: '100%',
    borderRadius: 3,
  },
  lightChartTimeLabel: {
    color: '#9CA3AF',
    fontSize: 8,
    fontWeight: '700',
    marginTop: 6,
  },
  lightNowMarkerBadge: {
    position: 'absolute',
    bottom: -15,
    backgroundColor: '#0D9488',
    borderRadius: 2,
    paddingVertical: 1,
    paddingHorizontal: 3,
  },
  lightNowMarkerText: {
    color: '#FFFFFF',
    fontSize: 6,
    fontWeight: '800',
  },

  // BOTTOM NAVIGATION TAB BAR
  lightBottomTabBar: {
    position: 'absolute',
    bottom: Platform.OS === 'web' ? 16 : 0,
    left: Platform.OS === 'web' ? '50%' : 0,
    right: 0,
    width: Platform.OS === 'web' ? 460 : '100%',
    transform: Platform.OS === 'web' ? [{ translateX: -230 }] : [],
    flexDirection: 'row',
    height: 64,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    borderWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: '#E5E7EB',
    borderRadius: Platform.OS === 'web' ? 32 : 0,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 8,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 20,
    zIndex: 100,
  },
  lightTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 3,
    minHeight: 44, // Target target 44px
  },
  lightTabItemActive: {
    borderBottomWidth: 3,
    borderBottomColor: '#0D9488',
    paddingBottom: 2,
  },
  lightTabLabel: {
    color: '#6B7280',
    fontSize: 10,
    fontWeight: '600',
  },
  lightTabLabelActive: {
    color: '#0D9488',
    fontWeight: '700',
  },

  // LIVE DIGITAL CLOCK
  lightTimingClockPanel: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 1,
  },
  lightTimingClockLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  lightTimingClockLabelText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
  },
  lightTimingClockTimeText: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  lightTimingClockRouteText: {
    fontSize: 12,
    fontWeight: '500',
  },
  lightSectionHeadingSmall: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginTop: 10,
    marginBottom: 5,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },

  // BLANK TIMINGS GATE
  lightBlankGateCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    textAlign: 'center',
    marginTop: 20,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.02,
    shadowRadius: 12,
    elevation: 2,
  },
  blankGateIcon: {
    marginBottom: 16,
    opacity: 0.8,
  },
  lightBlankGateTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 10,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightBlankGateDesc: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 24,
    maxWidth: 400,
    textAlign: 'center',
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  lightBlankGateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D9488',
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 30,
    gap: 8,
  },
  lightBlankGateButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },

  // CARD BASE STYLES
  lightCardTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightCardDescription: {
    color: '#4B5563',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 20,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },

  // METRICS & TELEMETRY
  lightMetricLabel: {
    color: '#4B5563',
    fontSize: 10,
    fontWeight: '600',
  },
  lightStatusPill: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginTop: 2,
  },
  lightStatusPillText: {
    fontSize: 9,
    fontWeight: '700',
  },
  lightMetricsMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 16,
    paddingTop: 12,
    gap: 12,
  },
  lightMetaLabel: {
    color: '#4B5563',
    fontSize: 11,
  },
  lightMetaValue: {
    color: '#111827',
    fontWeight: '600',
  },
  lightFallbackBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.15)',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 4,
    gap: 4,
  },
  lightFallbackBadgeText: {
    color: '#F59E0B',
    fontSize: 10,
    fontWeight: '700',
  },

  // OCR RAW DRAWER
  lightOcrDrawer: {
    marginTop: 0,
    padding: 16,
    borderColor: '#E5E7EB',
  },
  lightOcrDrawerTitle: {
    color: '#4B5563',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  lightOcrTextWrapper: {
    maxHeight: 120,
    backgroundColor: '#F8FAF9',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  lightOcrText: {
    color: '#4B5563',
    fontSize: 11,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    lineHeight: 16,
  },

  // ACCORDIONS
  lightAccordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    paddingTop: 16,
    gap: 6,
    marginTop: 12,
  },
  lightAccordionTitle: {
    color: '#0D9488',
    fontSize: 12,
    fontWeight: '600',
  },
  lightStopsDropdown: {
    marginTop: 16,
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    paddingTop: 16,
  },
  lightStopTimelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    zIndex: 2,
    marginTop: 6,
  },
  lightStopTimelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: '#E5E7EB',
    opacity: 0.8,
  },
  lightStopStationName: {
    color: '#4B5563',
    fontSize: 13,
    marginLeft: 12,
  },
  lightStopStationTerminal: {
    color: '#111827',
    fontWeight: '700',
  },

  // AI GUIDANCE
  lightGuidanceCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#7C3AED',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 24,
  },
  lightGuidanceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  lightGuidanceCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  markdownInnerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    width: '100%',
    alignSelf: 'stretch',
  },

  // METRICS
  lightMetricsContainer: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 8,
    elevation: 1,
  },
  lightMetricsTitle: {
    color: '#4B5563',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 14,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightMetricItem: {
    flex: 1,
    minWidth: 130,
    backgroundColor: '#F8FAF9',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  lightMetricValue: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },

  // SCANNING & UPLOADING OVERLAYS
  lightScanningLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#0D9488',
  },
  lightChangeImageOverlay: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  lightChangeImageText: {
    color: '#111827',
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 6,
  },
  uploadPlaceholder: {
    alignItems: 'center',
    padding: 20,
  },
  lightUploadIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  lightUploadText: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightUploadSubtext: {
    color: '#4B5563',
    fontSize: 12,
    fontFamily: Platform.OS === 'web' ? '"DM Sans", sans-serif' : 'System',
  },
  uploadResult: {
    marginTop: 10,
    color: '#115E59',
    fontSize: 14,
    fontWeight: '600',
  },
  lightScanningStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    justifyContent: 'center',
  },
  lightScanningStatusText: {
    color: '#0D9488',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
  },

  // ROUTE HEADERS
  lightSectionLabel: {
    color: '#0D9488',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
  },
  lightRouteName: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  lightLineBadge: {
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 100,
  },
  lightLineBadgeText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 11,
  },
  lightStopsBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 100,
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  lightStopsBubbleText: {
    color: '#0D9488',
    fontSize: 11,
    fontWeight: '700',
  },
  lightErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.15)',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  lightErrorText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '500',
    marginLeft: 10,
    flex: 1,
  },
  lightUploadZone: {
    height: 220,
    borderWidth: 2,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
    borderRadius: 16,
    backgroundColor: '#F8FAF9',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  lightUploadZoneActive: {
    borderColor: '#0D9488',
    borderStyle: 'solid',
    backgroundColor: '#CCFBF1',
  },
  lightUploadZoneLoading: {
    borderColor: '#0D9488',
    opacity: 0.8,
  },
  previewContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },

  // V2 APP SHELL SPACING
  appMainContent: {
    flex: 1,
    backgroundColor: '#F8FAF9',
  },
  appContentInner: {
    padding: clampPadding(16, 40),
    alignSelf: 'center',
    maxWidth: 900, // Max width 900px
    width: '100%',
  },
  imageStripContainer: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  imageStripImage: {
    width: '100%',
    height: '100%',
  },
  imageStripOverlay: {
    ...StyleSheet.absoluteFill,
  },
  schedulesBanner: {
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
    padding: 20,
    marginBottom: 8,
  },
  schedulesBannerBg: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  schedulesBannerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.45)', // dark overlay 45%
  },
  schedulesBannerContent: {
    position: 'relative',
    zIndex: 10,
    gap: 8,
  },
  bannerBadgePulseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 100,
    alignSelf: 'flex-start',
  },
  schedulesBannerBadgeText: {
    color: '#10B981',
    fontWeight: '700',
    fontSize: 10,
    marginLeft: 6,
  },
  schedulesBannerTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 24,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  schedulesStripContainer: {
    width: '100%',
    height: 140,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  schedulesStripImage: {
    width: '100%',
    height: '100%',
  },
  schedulesStripOverlay: {
    ...StyleSheet.absoluteFill,
  },
  schedulesStripCaption: {
    position: 'relative',
    zIndex: 10,
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  crowdHeroCard: {
    height: 200,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'flex-end',
    padding: 24,
    marginBottom: 8,
  },
  crowdHeroCardBg: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  crowdHeroCardOverlay: {
    ...StyleSheet.absoluteFill,
  },
  crowdHeroCardContent: {
    position: 'relative',
    zIndex: 10,
    gap: 6,
  },
  crowdHeroCardLabel: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  crowdHeroCardTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 22,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  congestSplitCard: {
    flexDirection: 'row',
    gap: 24,
    alignItems: 'center',
  },
  peakAlertHeading: {
    fontSize: Platform.OS === 'web' ? 'clamp(22px, 4vw, 36px)' as any : 24,
    fontWeight: '800',
    marginBottom: 12,
    fontFamily: Platform.OS === 'web' ? '"Plus Jakarta Sans", sans-serif' : 'System',
  },
  donutSection: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
  },
  donutWrapper: {
    position: 'relative',
    width: 90,
    height: 90,
    justifyContent: 'center',
    alignItems: 'center',
  },
  donutTextContainer: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  donutPercentText: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  adviceSplitLayout: {
    flexDirection: 'row',
    gap: 24,
    alignItems: 'stretch',
  },
  businessmanAdviceImage: {
    width: 220,
    height: 280,
    borderRadius: 16,
  },
  chartLegendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 20,
    justifyContent: 'center',
  },
  chartLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chartLegendColor: {
    width: 12,
    height: 12,
    borderRadius: 3,
  },
  chartLegendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
  },
  donutPercentLabel: {
    fontSize: 16,
    fontWeight: '800',
  },

  // Autocomplete suggestions styling
  autocompleteDropdown: {
    position: 'absolute',
    top: 52,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    zIndex: 999,
    paddingVertical: 6,
    ...Platform.select({
      web: {
        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
      } as any,
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 6,
        elevation: 5,
      }
    }),
  },
  autocompleteItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  autocompleteText: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '500',
  },
  inputGroupSource: {
    position: 'relative',
    zIndex: 15,
  },
  inputGroupDest: {
    position: 'relative',
    zIndex: 10,
  },

  // Simulated Live Service Status Ticker styling
  tickerContainer: {
    height: 36,
    backgroundColor: '#F0FDFA', // Light emerald teal wash
    borderBottomWidth: 1,
    borderBottomColor: '#CCFBF1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  tickerPulseCircle: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0D9488',
    marginRight: 10,
  },
  tickerText: {
    color: '#0F766E', // Sleek forest-teal tone
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  // Journey Impact Analytics styling
  impactWrapper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    padding: 20,
    marginVertical: 16,
  },
  impactTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  impactTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  impactGrid: {
    flexDirection: Platform.OS === 'web' ? 'row' as any : 'column',
    gap: 16,
    marginBottom: 16,
  },
  impactCol: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 16,
    backgroundColor: '#F9FAFB',
    gap: 10,
  },
  impactColActive: {
    borderColor: '#0D9488',
    backgroundColor: '#F0FDFA',
    ...Platform.select({
      web: {
        boxShadow: '0 0 12px rgba(13, 148, 136, 0.15)',
      } as any,
    }),
  },
  impactColHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  impactColTitleActive: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F766E',
  },
  greenPill: {
    backgroundColor: '#0D9488',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  greenPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  impactColTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  impactMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  impactMetricLabel: {
    fontSize: 12,
    color: '#6B7280',
  },
  impactMetricValBold: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F766E',
  },
  impactMetricVal: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  impactMetricValRed: {
    fontSize: 13,
    fontWeight: '600',
    color: '#DC2626',
  },

  // Environmental Leaf Card styling
  impactHighlightCard: {
    flexDirection: 'row',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
    borderRadius: 12,
    padding: 14,
    gap: 12,
    alignItems: 'center',
  },
  leafIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  markdownLeafCard: {
    color: '#065F46',
  }
}) as any;
