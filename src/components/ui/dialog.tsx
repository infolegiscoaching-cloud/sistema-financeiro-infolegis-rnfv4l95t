/* Dialog Component primitives - A component that displays a dialog (a modal that appears in the center of the screen) - from shadcn/ui (exposes Dialog, DialogTrigger, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, DialogClose, DialogOverlay, DialogPortal) */
import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs transition-all data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-200',
      className,
    )}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

export interface DialogContentProps extends React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  preventClose?: boolean
  onCloseAttempt?: () => void
  hideCloseButton?: boolean
  onInteractOutside?: (e: any) => void
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(
  (
    {
      className,
      children,
      preventClose = false,
      onCloseAttempt,
      hideCloseButton = false,
      onPointerDownOutside,
      onInteractOutside,
      onEscapeKeyDown,
      ...props
    },
    ref,
  ) => {
    const handleCloseButtonClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (preventClose) {
        e.preventDefault()
        e.stopPropagation()
        onCloseAttempt?.()
      }
    }

    const handlePointerDownOutside = (e: any) => {
      if (preventClose) {
        e.preventDefault()
        onCloseAttempt?.()
      }
      onPointerDownOutside?.(e)
    }

    const handleInteractOutside = (e: any) => {
      if (preventClose) {
        e.preventDefault()
        onCloseAttempt?.()
      }
      onInteractOutside?.(e)
    }

    const handleEscapeKeyDown = (e: any) => {
      if (preventClose) {
        e.preventDefault()
        onCloseAttempt?.()
      }
      onEscapeKeyDown?.(e)
    }

    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          onPointerDownOutside={handlePointerDownOutside}
          onInteractOutside={handleInteractOutside as any}
          onEscapeKeyDown={handleEscapeKeyDown}
          onCloseAutoFocus={(e) => {
            if (typeof document !== 'undefined' && document.body.style.pointerEvents === 'none') {
              document.body.style.pointerEvents = ''
            }
            props.onCloseAutoFocus?.(e)
          }}
          className={cn(
            'pointer-events-auto fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 rounded-xl border border-[#222736] bg-[#151821] text-slate-100 p-5 sm:p-6 shadow-2xl transition-all duration-200 ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] overflow-y-auto max-h-[90vh]',
            className,
          )}
          {...props}
        >
          {children}
          {!hideCloseButton &&
            (preventClose ? (
              <button
                type="button"
                onClick={handleCloseButtonClick}
                className="absolute right-3.5 top-3.5 rounded-lg p-1 text-slate-400 opacity-80 ring-offset-background transition-all hover:opacity-100 hover:bg-[#222736] hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 disabled:pointer-events-none"
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Fechar</span>
              </button>
            ) : (
              <DialogPrimitive.Close className="absolute right-3.5 top-3.5 rounded-lg p-1 text-slate-400 opacity-80 ring-offset-background transition-all hover:opacity-100 hover:bg-[#222736] hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-[#222736] data-[state=open]:text-slate-200">
                <X className="h-4 w-4" />
                <span className="sr-only">Fechar</span>
              </DialogPrimitive.Close>
            ))}
        </DialogPrimitive.Content>
      </DialogPortal>
    )
  },
)
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-col space-y-1.5 text-center sm:text-left', className)} {...props} />
)
DialogHeader.displayName = 'DialogHeader'

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2', className)}
    {...props}
  />
)
DialogFooter.displayName = 'DialogFooter'

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-lg font-semibold leading-none tracking-tight text-slate-100', className)}
    {...props}
  />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-slate-400', className)}
    {...props}
  />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
