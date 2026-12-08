# Tricolor Loader Implementation

## Overview

A beautiful Indian tricolor-inspired loader has been implemented across all CSV/database operations in the Spandan Monitoring System. The loader features a waving flag animation with the three colors of the Indian flag: **Saffron (#FF9933)**, **White (#FFFFFF)**, and **Green (#138808)**, complete with an animated Ashoka Chakra.

## Component Location

**File**: `src/components/ui/tricolor-loader.tsx`

## Component Variants

### 1. `<TricolorLoader />` - Base Component
The core animated flag component with configurable sizes:
- **Sizes**: `sm` (16x12), `md` (24x18), `lg` (32x24)
- **Animation**: Waving flag effect using SVG path animations with Bézier curves
- **Features**: 
  - Animated 8-spoke Ashoka Chakra that rotates
  - Wave animation on all three stripes
  - Smooth 2-second animation loop

### 2. `<TricolorLoaderOverlay />` - Full Page Loader
Full-screen overlay with backdrop blur for blocking operations:
- Used for **update/write operations** (0-1 second)
- Displays optional message
- Centered in viewport with semi-transparent background

### 3. `<TricolorLoaderInline />` - Inline Loader
Inline loader for content sections:
- Used for **fetch/read operations** (1-2 seconds)
- Displays optional message
- Fits within content sections

## Implementation Details

### Pages with Loaders

#### 1. Dashboard (`src/pages/Dashboard.tsx`)
- **Type**: Inline loader
- **Duration**: 1-2 seconds (simulated fetch)
- **Trigger**: On component mount and user changes
- **Message**: "Loading dashboard data..."

#### 2. Personnel (`src/pages/Personnel.tsx`)
- **Type**: Both inline and overlay
- **Operations**:
  - Inline: Initial data fetch (1-2 seconds)
  - Overlay: Add officer (0-1 second), Delete officer (0-1 second)
- **Messages**: 
  - "Loading personnel data..."
  - "Updating personnel data..."

#### 3. Management (`src/pages/Management.tsx`)
- **Type**: Both inline and overlay
- **Operations**:
  - Inline: Transfer data fetch (1-2 seconds)
  - Overlay: Initiate transfer (0-1 second), Approve/Deny transfer (0-1 second)
- **Messages**:
  - "Loading transfer data..."
  - "Processing transfer..."

#### 4. DistrictOverview (`src/pages/DistrictOverview.tsx`)
- **Type**: Inline loader
- **Duration**: 1-2 seconds
- **Trigger**: On district/subdistrict selection
- **Messages**:
  - "Loading district data..."
  - "Loading subdistrict data..."

#### 5. Alerts (`src/pages/Alerts.tsx`)
- **Type**: Inline loader
- **Duration**: 1-2 seconds
- **Trigger**: On component mount
- **Message**: "Loading alerts..."

## Animation Details

### Waving Flag Effect
The flag waves using SVG path animations with quadratic Bézier curves:
```typescript
// Wave pattern using Bézier curves (Q command)
M0,0 Q15,5 30,0 T60,0 T90,0 T120,0 L120,30 L0,30 Z
```

Each stripe alternates between:
- **Crest**: `Q15,5` (wave up)
- **Trough**: `Q15,-5` (wave down)

### Ashoka Chakra
- **Rotation**: 360° over 3 seconds
- **Features**: 8 spokes radiating from center
- **Colors**: Navy blue (#000080)

## Timing Specifications

### Fetch Operations (Read)
- **Duration**: 1-2 seconds (randomized)
- **Usage**: Dashboard, Personnel list, Transfers, Alerts
- **Reason**: Simulates CSV parsing and data retrieval

### Update Operations (Write)
- **Duration**: 0-1 second (randomized)
- **Usage**: Add/Delete personnel, Transfer operations
- **Reason**: Simulates CSV write operations

## Code Example

### Adding a Loader to a Page

```typescript
import { TricolorLoaderInline, TricolorLoaderOverlay } from '@/components/ui/tricolor-loader';
import { useState, useEffect } from 'react';

const MyPage = () => {
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  // Fetch operation (1-2 seconds)
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1000 + Math.random() * 1000);
    return () => clearTimeout(timer);
  }, []);

  // Update operation (0-1 second)
  const handleUpdate = async () => {
    setUpdating(true);
    await new Promise(resolve => setTimeout(resolve, Math.random() * 1000));
    // Perform update...
    setUpdating(false);
  };

  return (
    <>
      {updating && <TricolorLoaderOverlay message="Updating..." />}
      {loading ? (
        <TricolorLoaderInline message="Loading data..." />
      ) : (
        <div>Your content here</div>
      )}
    </>
  );
};
```

## Visual Design

### Colors (Indian Tricolor)
- **Saffron**: `#FF9933` - Courage and sacrifice
- **White**: `#FFFFFF` - Peace and truth
- **Green**: `#138808` - Faith and chivalry

### Accessibility
- Smooth animations (not jarring)
- Optional messages for screen readers
- Semi-transparent overlay for focus management

## Future Enhancements

- [ ] Add sound effects (optional)
- [ ] Integrate with actual API loading states
- [ ] Add progress percentage for long operations
- [ ] Custom animation speeds based on operation type
- [ ] Preload animation to prevent flash of unstyled content

## Testing

Build successful with no errors:
```bash
npm run build
✓ built in 9.75s
```

All TypeScript checks passed with no errors.
