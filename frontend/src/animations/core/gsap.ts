import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { Flip } from 'gsap/Flip'
import { SplitText } from 'gsap/SplitText'
import { Observer } from 'gsap/Observer'
import { Draggable } from 'gsap/Draggable'
import { MotionPathPlugin } from 'gsap/MotionPathPlugin'
import { CustomEase } from 'gsap/CustomEase'
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(
  useGSAP,
  ScrollTrigger,
  ScrollToPlugin,
  Flip,
  SplitText,
  Observer,
  Draggable,
  MotionPathPlugin,
  CustomEase,
  DrawSVGPlugin,
  MorphSVGPlugin,
)

export {
  gsap,
  useGSAP,
  ScrollTrigger,
  ScrollToPlugin,
  Flip,
  SplitText,
  Observer,
  Draggable,
  MotionPathPlugin,
  CustomEase,
  DrawSVGPlugin,
  MorphSVGPlugin,
}
