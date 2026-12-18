import './Checkbox.css'

/** The square mark of a card that is itself the control in select mode (see `Checkbox` for the real input). */
function SelectMark({ checked, overPicture = false, className }: { checked: boolean; overPicture?: boolean; className?: string }) {
  const classes = ['select-mark', checked && 'select-mark--checked', overPicture && 'select-mark--over', className]
  return <span className={classes.filter(Boolean).join(' ')} aria-hidden="true" />
}

export default SelectMark
