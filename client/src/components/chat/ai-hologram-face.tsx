import { useEffect, useRef, useState } from "react";
import * as THREE from 'three';

interface AIHologramFaceProps {
  isStreaming?: boolean;
  isListening?: boolean;
  chatType?: "general" | "private" | "design" | "wholesale";
}

export default function AIHologramFace({ 
  isStreaming = false, 
  isListening = false,
  chatType = "wholesale" 
}: AIHologramFaceProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene>();
  const rendererRef = useRef<THREE.WebGLRenderer>();
  const cameraRef = useRef<THREE.PerspectiveCamera>();
  const headGroupRef = useRef<THREE.Group>();
  const animationFrameRef = useRef<number>();
  const materialRef = useRef<THREE.ShaderMaterial>();
  const wireframeMaterialRef = useRef<THREE.LineBasicMaterial>();
  const clockRef = useRef(new THREE.Clock());
  const [isInitialized, setIsInitialized] = useState(false);
  const resourcesRef = useRef<(THREE.BufferGeometry | THREE.Material | THREE.Texture)[]>([]);

  // Create realistic human head geometry
  const createCustomHeadGeometry = () => {
    // Start with sphere but modify it heavily to look like a real human head
    const headGeometry = new THREE.SphereGeometry(1.0, 64, 48);
    
    const positions = headGeometry.attributes.position;
    const vertices = positions.array as Float32Array;
    
    // Transform each vertex to create a realistic human head shape
    for (let i = 0; i < vertices.length; i += 3) {
      let x = vertices[i];
      let y = vertices[i + 1];
      let z = vertices[i + 2];
      
      // Normalize to get direction
      const length = Math.sqrt(x * x + y * y + z * z);
      const nx = x / length;
      const ny = y / length;
      const nz = z / length;
      
      // Create realistic human head proportions
      let scale = 1.0;
      
      // Top of head (crown) - make it rounder but not too pointy
      if (ny > 0.7) {
        scale = 0.95 + (ny - 0.7) * 0.2; // Slight bulge at top
      }
      
      // Forehead area - slightly flatter and wider
      else if (ny > 0.2 && ny <= 0.7 && nz > 0) {
        const foreheadFactor = 1.0 - (ny - 0.2) * 0.1;
        scale = 0.88 + Math.abs(nx) * 0.15; // Wider temples
        z *= foreheadFactor; // Flatter forehead
      }
      
      // Face area - much flatter and more defined
      else if (ny > -0.4 && ny <= 0.2 && nz > 0) {
        scale = 0.85 + Math.abs(nx) * 0.2; // Wider cheekbones
        z *= 0.65; // Much flatter face
        
        // Create eye socket indentations
        if (Math.abs(nx) > 0.2 && Math.abs(nx) < 0.5 && ny > -0.1 && ny < 0.2) {
          z *= 0.9; // Eye socket depth
        }
        
        // Nose area - slight protrusion
        if (Math.abs(nx) < 0.15 && ny > -0.2 && ny < 0.1) {
          z *= 1.1; // Nose bump
        }
      }
      
      // Jaw and chin area - proper jaw line
      else if (ny > -0.8 && ny <= -0.4 && nz > 0) {
        const jawFactor = (-0.4 - ny) / 0.4; // 0 at cheek level, 1 at bottom
        scale = 0.9 - jawFactor * 0.25; // Taper toward chin
        z *= 0.8 + jawFactor * 0.1; // Slight jaw protrusion
        
        // Chin point
        if (Math.abs(nx) < 0.2 && ny < -0.6) {
          scale *= 0.8; // Pointed chin
        }
      }
      
      // Back of head - natural skull curve
      else if (nz <= 0) {
        if (ny > 0.3) {
          scale = 0.92; // Slightly flatter back-top
        } else if (ny > -0.3) {
          scale = 0.88; // Flatter back-middle
        } else {
          scale = 0.85; // Flatter back-bottom
        }
      }
      
      // Neck area (bottom part)
      if (ny < -0.8) {
        scale = 0.35 + (0.8 + ny) * 0.5; // Taper to neck
      }
      
      // Apply the scaling
      vertices[i] = nx * scale;
      vertices[i + 1] = ny * scale;
      vertices[i + 2] = nz * scale;
    }
    
    positions.needsUpdate = true;
    headGeometry.computeVertexNormals();
    
    return headGeometry;
  };

  // Create anatomically accurate human head and neck geometry
  const createRealisticHumanHeadGeometry = () => {
    const headGroup = new THREE.Group();
    
    // Create custom head geometry using proper head proportions
    const headGeometry = createCustomHeadGeometry();
    
    // Get vertex positions for modification
    const positions = headGeometry.attributes.position;
    const vertices = positions.array as Float32Array;
    
    // Apply anatomically correct human head proportions
    for (let i = 0; i < vertices.length; i += 3) {
      let x = vertices[i];
      let y = vertices[i + 1]; 
      let z = vertices[i + 2];
      
      const distance = Math.sqrt(x * x + y * y + z * z);
      const normalizedY = y; // -1 to 1
      const normalizedX = x;
      const normalizedZ = z;
      
      // Create realistic cranium shape (wider at temples, rounded top)
      if (y > 0.2) { // Upper head/cranium area
        const crownHeight = (y - 0.2) / 0.8; // 0 to 1
        const templeWidth = 1.0 - crownHeight * 0.15; // Narrow slightly at top
        x *= templeWidth;
        
        // Create natural skull curvature
        const skullCurve = 1.0 - crownHeight * 0.05;
        z *= skullCurve;
      }
      
      // Face region - create proper facial plane
      if (z > 0 && y > -0.6) {
        const faceDepth = 0.92; // Less flat than before
        const faceY = Math.max(0, (y + 0.6) / 1.6); // 0 at jaw, 1 at forehead
        
        // Natural face curvature - slightly convex
        const faceCurvature = 0.95 + Math.sin(faceY * Math.PI) * 0.05;
        z *= faceDepth * faceCurvature;
      }
      
      // Jaw and chin area - anatomically correct
      if (y < 0.1) {
        const jawY = Math.max(0, (0.1 - y) / 0.7); // 0 at cheekbone, 1 at bottom
        
        // Natural jaw tapering toward chin
        const jawTaper = 1.0 - jawY * 0.25;
        const chinPointedness = Math.max(0.7, 1.0 - Math.abs(x) * 1.2);
        
        x *= jawTaper * (jawY > 0.7 ? chinPointedness : 1.0);
        
        // Slight jaw forward projection
        if (z > 0) {
          z *= 1.0 + jawY * 0.08;
        }
      }
      
      // Back of head - natural occipital curve
      if (z < 0) {
        const backCurve = 0.88 + Math.sin(Math.abs(normalizedY) * Math.PI) * 0.05;
        z *= backCurve;
      }
      
      // Create cheekbone definition
      if (Math.abs(x) > 0.3 && y > -0.2 && y < 0.3 && z > 0) {
        const cheekboneStrength = (Math.abs(x) - 0.3) * 2.0;
        z *= 1.0 + cheekboneStrength * 0.08;
      }
      
      vertices[i] = x;
      vertices[i + 1] = y;
      vertices[i + 2] = z;
    }
    
    positions.needsUpdate = true;
    headGeometry.computeVertexNormals();
    
    // Create neck geometry
    const neckGeometry = new THREE.CylinderGeometry(0.32, 0.38, 0.8, 24, 8);
    const neckPositions = neckGeometry.attributes.position;
    const neckVertices = neckPositions.array as Float32Array;
    
    // Shape the neck naturally
    for (let i = 0; i < neckVertices.length; i += 3) {
      const x = neckVertices[i];
      const y = neckVertices[i + 1];
      const z = neckVertices[i + 2];
      
      // Natural neck curvature - slightly forward lean
      const heightFactor = (y + 0.4) / 0.8; // 0 at bottom, 1 at top
      const forwardLean = heightFactor * 0.15;
      
      neckVertices[i + 2] = z + forwardLean;
      
      // Adam's apple area for male characteristics
      if (z > 0 && Math.abs(y) < 0.1) {
        neckVertices[i + 2] = z + 0.05;
      }
    }
    
    neckPositions.needsUpdate = true;
    neckGeometry.computeVertexNormals();
    
    // Position neck below head
    const neckMesh = new THREE.Mesh(neckGeometry, new THREE.MeshBasicMaterial({ visible: false }));
    neckMesh.position.set(0, -1.2, 0.05);
    
    headGroup.add(new THREE.Mesh(headGeometry, new THREE.MeshBasicMaterial({ visible: false })));
    headGroup.add(neckMesh);
    
    // Merge geometries for single mesh
    const mergedGeometry = new THREE.BufferGeometry();
    const headVertices = headGeometry.attributes.position.array;
    const neckVerticesTransformed = [];
    
    // Transform neck vertices to world position
    for (let i = 0; i < neckVertices.length; i += 3) {
      neckVerticesTransformed.push(
        neckVertices[i],
        neckVertices[i + 1] - 1.2,
        neckVertices[i + 2] + 0.05
      );
    }
    
    const combinedVertices = new Float32Array(headVertices.length + neckVerticesTransformed.length);
    combinedVertices.set(headVertices);
    combinedVertices.set(neckVerticesTransformed, headVertices.length);
    
    mergedGeometry.setAttribute('position', new THREE.BufferAttribute(combinedVertices, 3));
    
    // Generate UVs and normals
    mergedGeometry.computeVertexNormals();
    
    resourcesRef.current.push(headGeometry, neckGeometry, mergedGeometry);
    
    return mergedGeometry;
  };

  // Create detailed and realistic facial features
  const createDetailedFacialFeatures = () => {
    const featuresGroup = new THREE.Group();
    
    // Create realistic eyes with proper anatomy
    const createEye = (isLeft: boolean) => {
      const eyeGroup = new THREE.Group();
      const xPosition = isLeft ? -0.22 : 0.22;
      
      // Eyeball - more realistic shape
      const eyeballGeometry = new THREE.SphereGeometry(0.06, 16, 12);
      const eyeballMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x001122,
        transparent: true,
        opacity: 0.8
      });
      const eyeball = new THREE.Mesh(eyeballGeometry, eyeballMaterial);
      eyeball.position.set(xPosition, 0.12, 0.4);
      eyeGroup.add(eyeball);
      
      // Iris and pupil
      const irisGeometry = new THREE.CircleGeometry(0.025, 16);
      const irisMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x0066aa,
        transparent: true,
        opacity: 0.9
      });
      const iris = new THREE.Mesh(irisGeometry, irisMaterial);
      iris.position.set(xPosition, 0.12, 0.44);
      eyeGroup.add(iris);
      
      // Pupil
      const pupilGeometry = new THREE.CircleGeometry(0.012, 12);
      const pupilMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x000000,
        transparent: true,
        opacity: 1.0
      });
      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.set(xPosition, 0.12, 0.442);
      eyeGroup.add(pupil);
      
      // Upper eyelid
      const upperLidGeometry = new THREE.RingGeometry(0.03, 0.065, 8, 2, 0, Math.PI);
      const lidMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x004488,
        transparent: true,
        opacity: 0.6
      });
      const upperLid = new THREE.Mesh(upperLidGeometry, lidMaterial);
      upperLid.position.set(xPosition, 0.135, 0.41);
      upperLid.rotation.z = Math.PI;
      eyeGroup.add(upperLid);
      
      // Lower eyelid
      const lowerLid = new THREE.Mesh(upperLidGeometry, lidMaterial);
      lowerLid.position.set(xPosition, 0.105, 0.41);
      eyeGroup.add(lowerLid);
      
      // Eyebrow
      const eyebrowGeometry = new THREE.PlaneGeometry(0.15, 0.02);
      const eyebrowMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x0077bb,
        transparent: true,
        opacity: 0.7
      });
      const eyebrow = new THREE.Mesh(eyebrowGeometry, eyebrowMaterial);
      eyebrow.position.set(xPosition, 0.2, 0.38);
      eyeGroup.add(eyebrow);
      
      resourcesRef.current.push(
        eyeballGeometry, eyeballMaterial, irisGeometry, irisMaterial,
        pupilGeometry, pupilMaterial, upperLidGeometry, lidMaterial,
        eyebrowGeometry, eyebrowMaterial
      );
      
      return eyeGroup;
    };
    
    // Add both eyes
    featuresGroup.add(createEye(true));  // Left eye
    featuresGroup.add(createEye(false)); // Right eye
    
    // Create realistic nose
    const createNose = () => {
      const noseGroup = new THREE.Group();
      
      // Nose bridge
      const bridgeGeometry = new THREE.BoxGeometry(0.04, 0.15, 0.12);
      const noseMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x0088cc,
        transparent: true,
        opacity: 0.6
      });
      const bridge = new THREE.Mesh(bridgeGeometry, noseMaterial);
      bridge.position.set(0, 0.05, 0.46);
      noseGroup.add(bridge);
      
      // Nose tip
      const tipGeometry = new THREE.SphereGeometry(0.025, 12, 8);
      const tip = new THREE.Mesh(tipGeometry, noseMaterial);
      tip.position.set(0, -0.02, 0.5);
      noseGroup.add(tip);
      
      // Nostrils
      const nostrilGeometry = new THREE.SphereGeometry(0.008, 8, 6);
      const nostrilMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x002244,
        transparent: true,
        opacity: 0.8
      });
      
      const leftNostril = new THREE.Mesh(nostrilGeometry, nostrilMaterial);
      leftNostril.position.set(-0.015, -0.05, 0.48);
      noseGroup.add(leftNostril);
      
      const rightNostril = new THREE.Mesh(nostrilGeometry, nostrilMaterial);
      rightNostril.position.set(0.015, -0.05, 0.48);
      noseGroup.add(rightNostril);
      
      resourcesRef.current.push(
        bridgeGeometry, noseMaterial, tipGeometry,
        nostrilGeometry, nostrilMaterial
      );
      
      return noseGroup;
    };
    
    featuresGroup.add(createNose());
    
    // Create realistic mouth and lips
    const createMouth = () => {
      const mouthGroup = new THREE.Group();
      
      // Upper lip
      const upperLipGeometry = new THREE.CylinderGeometry(0.08, 0.06, 0.025, 16, 1, false, 0, Math.PI);
      const lipMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x0099dd,
        transparent: true,
        opacity: 0.8
      });
      const upperLip = new THREE.Mesh(upperLipGeometry, lipMaterial);
      upperLip.position.set(0, -0.18, 0.46);
      upperLip.rotation.z = Math.PI;
      mouthGroup.add(upperLip);
      
      // Lower lip  
      const lowerLipGeometry = new THREE.CylinderGeometry(0.075, 0.055, 0.03, 16, 1, false, 0, Math.PI);
      const lowerLip = new THREE.Mesh(lowerLipGeometry, lipMaterial);
      lowerLip.position.set(0, -0.205, 0.46);
      mouthGroup.add(lowerLip);
      
      // Mouth opening
      const mouthOpeningGeometry = new THREE.PlaneGeometry(0.12, 0.008);
      const mouthOpeningMaterial = new THREE.MeshBasicMaterial({ 
        color: 0x001122,
        transparent: true,
        opacity: 0.9
      });
      const mouthOpening = new THREE.Mesh(mouthOpeningGeometry, mouthOpeningMaterial);
      mouthOpening.position.set(0, -0.192, 0.47);
      mouthGroup.add(mouthOpening);
      
      resourcesRef.current.push(
        upperLipGeometry, lipMaterial, lowerLipGeometry,
        mouthOpeningGeometry, mouthOpeningMaterial
      );
      
      return mouthGroup;
    };
    
    featuresGroup.add(createMouth());
    
    // Create realistic ears
    const createEars = () => {
      const earsGroup = new THREE.Group();
      
      const createEar = (isLeft: boolean) => {
        const earGroup = new THREE.Group();
        const xPosition = isLeft ? -0.85 : 0.85;
        
        // Outer ear (pinna)
        const outerEarGeometry = new THREE.SphereGeometry(0.12, 16, 12);
        const earMaterial = new THREE.MeshBasicMaterial({ 
          color: 0x0077aa,
          transparent: true,
          opacity: 0.7
        });
        
        // Modify ear shape
        const earPositions = outerEarGeometry.attributes.position;
        const earVertices = earPositions.array as Float32Array;
        
        for (let i = 0; i < earVertices.length; i += 3) {
          let x = earVertices[i];
          let y = earVertices[i + 1];
          let z = earVertices[i + 2];
          
          // Flatten the inner side and create ear shape
          if (isLeft) {
            if (x > 0) x *= 0.3; // Flatten inner side
            else x *= 1.2; // Extend outer side
          } else {
            if (x < 0) x *= 0.3; // Flatten inner side
            else x *= 1.2; // Extend outer side
          }
          
          // Create ear curvature
          y *= 1.4; // Make ear taller
          z *= 0.6; // Make ear thinner
          
          earVertices[i] = x;
          earVertices[i + 1] = y;
          earVertices[i + 2] = z;
        }
        
        earPositions.needsUpdate = true;
        outerEarGeometry.computeVertexNormals();
        
        const outerEar = new THREE.Mesh(outerEarGeometry, earMaterial);
        outerEar.position.set(xPosition, 0.05, -0.1);
        outerEar.rotation.y = isLeft ? -0.2 : 0.2;
        outerEar.rotation.z = isLeft ? 0.1 : -0.1;
        earGroup.add(outerEar);
        
        // Inner ear details
        const innerEarGeometry = new THREE.SphereGeometry(0.06, 12, 8);
        const innerEarMaterial = new THREE.MeshBasicMaterial({ 
          color: 0x005588,
          transparent: true,
          opacity: 0.6
        });
        const innerEar = new THREE.Mesh(innerEarGeometry, innerEarMaterial);
        innerEar.position.set(xPosition * 0.9, 0.05, -0.08);
        innerEar.scale.set(0.7, 0.8, 0.3);
        earGroup.add(innerEar);
        
        // Earlobe
        const earlobeGeometry = new THREE.SphereGeometry(0.035, 12, 8);
        const earlobe = new THREE.Mesh(earlobeGeometry, earMaterial);
        earlobe.position.set(xPosition * 0.95, -0.12, -0.08);
        earlobe.scale.set(1.0, 1.2, 0.8);
        earGroup.add(earlobe);
        
        resourcesRef.current.push(
          outerEarGeometry, earMaterial, innerEarGeometry, 
          innerEarMaterial, earlobeGeometry
        );
        
        return earGroup;
      };
      
      // Add both ears
      earsGroup.add(createEar(true));  // Left ear
      earsGroup.add(createEar(false)); // Right ear
      
      return earsGroup;
    };
    
    featuresGroup.add(createEars());
    
    return featuresGroup;
  };

  // Advanced holographic material with scanning lines effect
  const createHolographicScanlineMaterial = () => {
    const vertexShader = `
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;
    
    const fragmentShader = `
      uniform float time;
      uniform vec3 color;
      uniform float opacity;
      uniform float scanlineIntensity;
      uniform float scanlineFrequency;
      uniform float fadeDistance;
      uniform vec3 cameraPosition;
      
      varying vec3 vWorldPosition;
      varying vec3 vNormal;
      varying vec2 vUv;
      
      void main() {
        // Calculate distance from camera for fade effect
        float distance = length(vWorldPosition - cameraPosition);
        float fade = 1.0 - smoothstep(0.0, fadeDistance, distance);
        
        // Create horizontal scanning lines effect
        float scanline = sin(vWorldPosition.y * scanlineFrequency + time * 2.0) * 0.5 + 0.5;
        scanline = pow(scanline, 3.0) * scanlineIntensity;
        
        // Add vertical scanning waves for more realistic effect
        float verticalWave = sin(vWorldPosition.y * 15.0 + time * 1.5) * 0.1;
        scanline += verticalWave;
        
        // Fresnel effect for rim lighting
        vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - dot(vNormal, viewDirection), 2.0);
        
        // Base hologram glow
        vec3 baseColor = color * (0.3 + fresnel * 0.7);
        
        // Add scanline effect
        vec3 finalColor = baseColor + (baseColor * scanline);
        
        // Subtle flicker effect
        float flicker = sin(time * 10.0) * 0.02 + 0.98;
        
        gl_FragColor = vec4(finalColor * flicker, opacity * fade * (0.6 + scanline * 0.4));
      }
    `;
    
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        time: { value: 0.0 },
        color: { value: new THREE.Color(0x00ccff) },
        opacity: { value: 0.8 },
        scanlineIntensity: { value: 0.8 },
        scanlineFrequency: { value: 12.0 },
        fadeDistance: { value: 10.0 },
        cameraPosition: { value: new THREE.Vector3(0, 0, 2.5) }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    
    resourcesRef.current.push(material);
    return material;
  };

  // Enhanced wireframe material
  const createEnhancedWireframeMaterial = () => {
    const material = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.6,
      linewidth: 1.5
    });
    
    resourcesRef.current.push(material);
    return material;
  };

  // Initialize the scene
  useEffect(() => {
    if (!mountRef.current || isInitialized) return;

    try {
      // Scene setup
      const scene = new THREE.Scene();
      sceneRef.current = scene;

      // Camera with better positioning
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 0.1, 2.5);
      camera.lookAt(0, 0, 0);
      cameraRef.current = camera;

      // Renderer with enhanced settings
      const renderer = new THREE.WebGLRenderer({ 
        antialias: true, 
        alpha: true,
        powerPreference: "high-performance"
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      // Create realistic head geometry and advanced materials
      const headGeometry = createRealisticHumanHeadGeometry();
      const facialFeatures = createDetailedFacialFeatures();
      const holographicMaterial = createHolographicScanlineMaterial();
      const wireframeMaterial = createEnhancedWireframeMaterial();
      
      materialRef.current = holographicMaterial;
      wireframeMaterialRef.current = wireframeMaterial;

      // Basic material doesn't need camera position

      // Create head group
      const headGroup = new THREE.Group();
      
      // Solid holographic mesh
      const solidHead = new THREE.Mesh(headGeometry, holographicMaterial);
      headGroup.add(solidHead);
      
      // Wireframe overlay using EdgesGeometry for cleaner lines
      const wireframeGeometry = new THREE.EdgesGeometry(headGeometry, 15); // Only show significant edges
      const wireframeHead = new THREE.LineSegments(wireframeGeometry, wireframeMaterial);
      headGroup.add(wireframeHead);
      
      // Add facial features
      headGroup.add(facialFeatures);
      
      // Position and scale
      headGroup.scale.set(0.6, 0.6, 0.6);
      headGroup.position.set(0, -0.05, 0);
      
      headGroupRef.current = headGroup;
      scene.add(headGroup);

      // Professional holographic lighting setup
      const ambientLight = new THREE.AmbientLight(0x002244, 0.15);
      scene.add(ambientLight);
      
      // Main key light - frontal illumination for facial definition
      const keyLight = new THREE.DirectionalLight(0x0099ff, 0.8);
      keyLight.position.set(0, 0.8, 3);
      keyLight.target.position.set(0, 0, 0);
      keyLight.castShadow = false; // No shadows for hologram
      scene.add(keyLight);
      scene.add(keyLight.target);
      
      // Rim lighting for holographic glow - left side
      const rimLightLeft = new THREE.DirectionalLight(0x00aaff, 0.6);
      rimLightLeft.position.set(-2, 0.5, 1);
      rimLightLeft.target.position.set(0, 0, 0);
      scene.add(rimLightLeft);
      scene.add(rimLightLeft.target);
      
      // Rim lighting for holographic glow - right side
      const rimLightRight = new THREE.DirectionalLight(0x00aaff, 0.6);
      rimLightRight.position.set(2, 0.5, 1);
      rimLightRight.target.position.set(0, 0, 0);
      scene.add(rimLightRight);
      scene.add(rimLightRight.target);
      
      // Back light for depth and separation
      const backLight = new THREE.DirectionalLight(0x0066aa, 0.4);
      backLight.position.set(0, 0, -3);
      backLight.target.position.set(0, 0, 0);
      scene.add(backLight);
      scene.add(backLight.target);
      
      // Additional point light for facial feature highlighting
      const faceLight = new THREE.PointLight(0x00ccff, 0.5, 5);
      faceLight.position.set(0, 0.2, 2);
      scene.add(faceLight);

      mountRef.current.appendChild(renderer.domElement);
      setIsInitialized(true);

      // Enhanced animation loop
      const animate = () => {
        if (!renderer || !scene || !camera) return;

        animationFrameRef.current = requestAnimationFrame(animate);

        const time = clockRef.current.getElapsedTime();
        
        // Update shader uniforms for holographic effects
        if (holographicMaterial) {
          holographicMaterial.uniforms.time.value = time;
          holographicMaterial.uniforms.cameraPosition.value = camera.position;
          
          // Update based on state
          if (isStreaming) {
            holographicMaterial.uniforms.opacity.value = 0.9;
            holographicMaterial.uniforms.scanlineIntensity.value = 1.2;
          } else if (isListening) {
            holographicMaterial.uniforms.opacity.value = 0.8;
            holographicMaterial.uniforms.scanlineIntensity.value = 1.0;
          } else {
            holographicMaterial.uniforms.opacity.value = 0.7;
            holographicMaterial.uniforms.scanlineIntensity.value = 0.8;
          }
        }
        
        // Sophisticated life-like animations
        if (headGroup) {
          // Natural idle head movement - very subtle
          const idleMovement = {
            rotationY: Math.sin(time * 0.2) * 0.05 + Math.sin(time * 0.7) * 0.02,
            rotationX: Math.sin(time * 0.15) * 0.025 + Math.cos(time * 0.6) * 0.015,
            rotationZ: Math.sin(time * 0.3) * 0.008
          };
          
          // Enhanced breathing cycle - more realistic
          const breathCycle = time * 0.8;
          const inhale = (Math.sin(breathCycle) + 1) / 2; // 0 to 1
          const breathScale = 1 + (inhale * 0.015 + Math.sin(breathCycle * 2) * 0.003);
          
          // Micro movements for realism
          const microMovements = {
            posY: Math.sin(time * 1.2) * 0.008 + Math.sin(time * 0.9) * 0.005,
            posX: Math.sin(time * 0.4) * 0.003,
            posZ: Math.sin(time * 0.35) * 0.002
          };
          
          // Apply all movements
          headGroup.rotation.y = idleMovement.rotationY;
          headGroup.rotation.x = idleMovement.rotationX;
          headGroup.rotation.z = idleMovement.rotationZ;
          
          headGroup.position.set(
            microMovements.posX,
            -0.05 + microMovements.posY,
            microMovements.posZ
          );
          
          headGroup.scale.set(
            0.6 * breathScale,
            0.6 * breathScale,
            0.6 * breathScale
          );
          
          // Animate facial features for extra realism
          const facialFeatures = headGroup.children.find(child => 
            child.children && child.children.length > 0
          );
          
          if (facialFeatures) {
            // Subtle eye movement simulation
            const eyeMovement = Math.sin(time * 0.1) * 0.002;
            facialFeatures.children.forEach((feature, index) => {
              if (index < 2) { // Eyes
                feature.rotation.y = eyeMovement * (index === 0 ? 1 : -1);
              }
            });
          }
        }
        
        // Dynamic lighting adjustments with proper type checking
        scene.children.forEach((child, index) => {
          if (child instanceof THREE.Light) {
            if (child instanceof THREE.DirectionalLight || child instanceof THREE.PointLight) {
              const originalIntensity = [0.8, 0.6, 0.6, 0.4, 0.5][index] || 0.5;
              const flicker = Math.sin(time * 8 + index) * 0.02 + 1;
              child.intensity = originalIntensity * flicker;
            }
          }
        });

        renderer.render(scene, camera);
      };

      animate();

    } catch (error) {
      console.error('Error initializing hologram:', error);
    }

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      resourcesRef.current.forEach(resource => {
        if ('dispose' in resource) {
          resource.dispose();
        }
      });
      
      if (rendererRef.current && mountRef.current?.contains(rendererRef.current.domElement)) {
        mountRef.current.removeChild(rendererRef.current.domElement);
        rendererRef.current.dispose();
      }
    };
  }, []);

  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (!rendererRef.current || !cameraRef.current || !mountRef.current) return;
      
      const width = mountRef.current.clientWidth;
      const height = mountRef.current.clientHeight;
      
      cameraRef.current.aspect = width / height;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(width, height);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    if (mountRef.current) {
      resizeObserver.observe(mountRef.current);
      handleResize();
    }

    return () => resizeObserver.disconnect();
  }, [isInitialized]);

  // Update material based on props and chat type
  useEffect(() => {
    if (materialRef.current && wireframeMaterialRef.current) {
      // Set colors based on chat type
      let color = new THREE.Color(0x00ffff);
      switch (chatType) {
        case "wholesale":
          color = new THREE.Color(0x00ffff); // Cyan for wholesale
          break;
        case "design":
          color = new THREE.Color(0xff00ff); // Magenta for design
          break;
        case "private":
          color = new THREE.Color(0x00ff00); // Green for private
          break;
        default:
          color = new THREE.Color(0x0099ff); // Blue for general
      }
      
      materialRef.current.uniforms.color.value = color;
      wireframeMaterialRef.current.color = color;
    }
  }, [isStreaming, isListening, chatType]);

  return (
    <div className="w-full h-full relative">
      <div 
        ref={mountRef} 
        className="w-full h-full overflow-hidden"
        style={{ 
          minHeight: '150px',
          background: 'radial-gradient(circle at center, rgba(0,50,100,0.2) 0%, rgba(0,0,0,0.95) 100%)'
        }}
      />
      
      {/* Enhanced status indicator */}
      <div className="absolute bottom-2 left-2 text-xs text-cyan-400 opacity-70 font-mono">
        {isStreaming ? "● ПЕРЕДАЧА ДАННЫХ" : isListening ? "● АНАЛИЗ СИГНАЛА" : "● ГОЛОГРАММА АКТИВНА"}
      </div>
      
      {/* Hologram quality indicator */}
      <div className="absolute top-2 right-2 text-xs text-cyan-400 opacity-50 font-mono">
        HOLO-v2.1
      </div>
    </div>
  );
}