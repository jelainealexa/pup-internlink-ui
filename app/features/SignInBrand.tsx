import type { ReactNode } from "react";

export function SignInBrand({ logo }: { logo: ReactNode }) {
  return (
    <div className="sign-in-brand">
      <div className="sign-in-brand__art" aria-hidden="true">
        <div className="sign-in-brand__orbit sign-in-brand__orbit--front">
          <span className="sign-in-brand__light" />
          <span className="sign-in-brand__light sign-in-brand__light--accent" />
        </div>
        <div className="sign-in-brand__orbit sign-in-brand__orbit--back">
          <span className="sign-in-brand__light" />
        </div>
        <span className="sign-in-brand__spark sign-in-brand__spark--top" />
        <span className="sign-in-brand__spark sign-in-brand__spark--left" />
        <span className="sign-in-brand__spark sign-in-brand__spark--right" />
      </div>

      <div className="sign-in-brand__logo">{logo}</div>
      <p className="sign-in-brand__caption">Academic internship management</p>

      <div className="sign-in-brand__cards" aria-hidden="true">
        <div className="sign-in-brand__card sign-in-brand__card--hours">
          <div className="sign-in-brand__card-heading">
            <span className="sign-in-brand__icon">
              <i className="sign-in-brand__clock" />
            </span>
            Training hours
          </div>
          <div className="sign-in-brand__hours">
            <strong>128</strong> / 200 hrs
          </div>
          <div className="sign-in-brand__meter">
            <span />
          </div>
        </div>

        <div className="sign-in-brand__card sign-in-brand__card--journal">
          <span className="sign-in-brand__icon">
            <i className="sign-in-brand__paper" />
          </span>
          <div>
            <strong>Weekly journal</strong>
            <small>Entry submitted</small>
          </div>
        </div>

        <div className="sign-in-brand__card sign-in-brand__card--approval">
          <span className="sign-in-brand__icon">
            <i className="sign-in-brand__check" />
          </span>
          <div>
            <strong>Log approved</strong>
            <small>Supervisor review</small>
          </div>
        </div>
      </div>
    </div>
  );
}