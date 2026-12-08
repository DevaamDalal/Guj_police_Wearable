import { Leapfrog } from 'ldrs/react';

interface TricolorLoaderProps {
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

/**
 * Tricolor loader using Leapfrog animation
 * Color: Saffron (#FF9933)
 */
export const TricolorLoader = ({ size = 'md', className }: TricolorLoaderProps) => {
    const sizeMap = {
        sm: '40',
        md: '60',
        lg: '80',
    };

    return (
        <div className={className}>
            <Leapfrog
                size={sizeMap[size]}
                speed="2.5"
                color="#FF9933"
            />
        </div>
    );
};

/**
 * Full-page tricolor loader overlay
 */
export const TricolorLoaderOverlay = ({ message }: { message?: string }) => {
    return (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
            <TricolorLoader size="lg" />
        </div>
    );
};

/**
 * Inline tricolor loader for smaller sections
 */
export const TricolorLoaderInline = ({ message }: { message?: string }) => {
    return (
        <div className="flex items-center justify-center py-12">
            <TricolorLoader size="lg" />
        </div>
    );
};
